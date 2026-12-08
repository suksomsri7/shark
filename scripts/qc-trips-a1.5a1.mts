// QC — TRIPS A1.5a1 · สมุดบัญชีเอเจนซี่ รอบ a1 (แกนสมุด): migration a1 · ตัวเขียนเดียว postAgentLedgerInTx · กันซ้ำ · seq ต่อเนื่องภายใต้การแข่ง
//   · แยกร้าน · คำอนุมัติ (คืน/ปรับ) · ตัวตัดสินวงเงินบริสุทธิ์ · ตัวคิดบริสุทธิ์ (ชุด CHARGE · CANCELLATION · แยกบรรทัด · entityId) · ตัวอ่าน · งานกระทบยอด
// oracle ของผู้เขียนข้อสอบ — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A1.5.md ร่าง 2 (§1.1–§1.5 §1.8 §1.10 §2.1–§2.4 §2.6 §4 §5.1–§5.3 §7.1 §7.4 §8.1 + มติ §9) — รอบ a1 เท่านั้น
//   a2 (บริการร้าน agency · สิทธิ์ · audit USER) · a3/a3b/a4 (ยืนยัน · ผู้ใช้ข้อมูล · ยกเลิก) ไม่อยู่ข้อสอบนี้
//   ข้อที่ใบไม่ระบุรูป input/ผล = "ชั่วคราว" (ป้าย [ชั่วคราว] ในชื่อข้อ · รายการใน PROVISIONAL ท้ายผล) — ผู้คุมตัดสินแล้วรัดตามจริง ห้ามผ่อนความหมาย
//
// กลุ่ม (ป้ายระดับในชื่อข้อ: [pure] [service] [code] [db]):
//   PC ตัวควบคุม (เขียวก่อนมีงาน)   Q คิวรีก่อนลง §2.2   S ขอบเขต/งบ/ตัวเขียนเดียว §2.6 §5.1 §5.2   M migration §2.1 (หลังลงฐาน)
//   C บริสุทธิ์ §1.5 §1.6.1 §1.7 §1.10 §4.4   L ตัวเขียน §4.2 §5.3   A คำอนุมัติ §1.10   T ตัวอ่าน/แยกร้าน   J งานกระทบยอด §5.2 §4.4 ฉ   Z ปิดท้าย (PDPA · audit · ตารางเงินลูกค้า · L1–L3)
//   ข้อที่ของยังไม่มี ⇒ แดงพร้อมคำว่า "ยังไม่สร้าง (not built)" (notBuilt) ต่อข้อ · ข้อสอบ/ฟิกซ์เจอร์พัง ⇒ broken (PC-* · FATAL)
//
// 🔴 ร้านชั่วคราว slug `trips-a15a-*` (ผู้ใช้ `trips-a15a-*@qc.invalid` · ตัวตนเอเจนซี่ displayName ขึ้นต้น `a15aqc`) ลบใน finally + กวาดค้างตอนเริ่ม
//    สมุดของร้านชั่วคราวลบด้วย GUC shark.ledger_purge ใน tx (ทางของฟิกซ์เจอร์ · แบบ qc-trips-a1.1 purgeLedger) · ร้าน seed/ร้านอื่นอ่านอย่างเดียว
// 🔴 การปลอมยอด (หัวสมุด · แถวรวมไม่ตรง) ทำด้วย SQL ดิบบนร้านของข้อสอบเท่านั้น (ทางฟิกซ์เจอร์ · ตารางหัวสมุดไม่มี trigger มติ R6)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.5a1.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { changedOnlyByMainMerge, fromMainMerge } from "./trips-main-merge.mjs";
import { A15A2_FILES, A15A3_FILES, A15A3B_FILES, A15A4_FILES, A15_CORE, A15_FILES, A15_MIGRATION, A15_ORACLE, A15_WRITER, a15ControlOk } from "./trips-lane-a15.mjs";
import { AGENCY_BALANCE_DRIFT_SQL } from "./trips-agency-invariants.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ledger/TRIPS-PROCESS-LEAN.md §2: ข้อขอบเขต (diff/งบ/ตัวช่วยเลน) เป็นข้อมูล ไม่ใช่ด่าน

const LABEL = "qc-trips-a1.5a1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ harness (แบบ qc-trips-a1.4a2) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const PROVISIONAL: string[] = [];
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 320); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
let INV_TIDS: string[] = [];
let invGuard: ((tids: string[]) => Promise<string[]>) | null = null;
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (/\[ชั่วคราว/.test(name)) PROVISIONAL.push(id);
  let base: Set<string> | null = null;
  if (invGuard && INV_TIDS.length) { try { base = new Set(await invGuard(INV_TIDS)); } catch { base = null; } }
  if (base?.size) INFO.push(`${id}: ค่าคงที่ผิดค้างจากข้อก่อน ${base.size} รายการ (ไม่นับในข้อนี้) ${[...base].slice(0, 3).join(" · ")}`);
  try {
    await fn();
    const b0 = base, g0 = invGuard;
    if (b0 && g0) { const left = (await g0(INV_TIDS)).filter((v) => !b0.has(v)); if (left.length) throw new AssertFail(`ข้อนี้ทิ้งค่าคงที่ L1–L3/L11 ผิดไว้: ${fmt(left.slice(0, 4))}`); }
    record(id, name, "PASS", "");
  } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a15aqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a15a-";
const EMAIL_PREFIX = "trips-a15a-";
const IDN_MARK = "a15aqc";
const CTL_PREFIX = "_qc_a15a_ctl_";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA15${p}${hex(6)}`;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const isDeadlock = (r: Rec) => /40P01|deadlock|P2034/i.test(`${String(r.e ?? "")} ${String(r.pg ?? "")} ${String(r.message ?? "")}`);

// ═══════════════ สเปก (ใบ §1.1 §1.4 §2.1 §5.1–§5.3) ═══════════════
const TM = "src/lib/modules/trips/", AM = "src/lib/modules/agency/";
const JOBS = TM + "jobs.ts", IDX = TM + "index.ts", MJ = "src/lib/platform/minute-jobs.ts";
const FACADE_KINDS = ["WALLET_TOPUP", "PAYMENT", "REFUND_TO_AGENT", "ADJUSTMENT"] as const;
const NON_FACADE_KINDS = ["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP", "CANCELLATION", "COMMISSION_EARNED", "COMMISSION_PAID", "WHT_WITHHELD", "COMMISSION_CLAWBACK"];
/** §1.1 เครื่องหมาย (บวก = เอเจนซี่ค้างร้าน) — ตารางของข้อสอบ (ไม่ import ของผู้สร้าง) */
const SIGN_POS = ["CHARGE", "CHARGE_PASS_THROUGH", "WHT_GROSSUP", "REFUND_TO_AGENT"], SIGN_NEG = ["COMMISSION_NETTED", "COMMISSION_VAT", "PAYMENT", "WALLET_TOPUP"], SIGN_ANY = ["CANCELLATION", "ADJUSTMENT"];
const A1_TRIPS_FNS = ["postAgentLedgerInTx", "requestAgentLedgerApproval", "agentLedgerFactsOf", "agentLedgerPageOf", "runAgentLedgerReconcile"] as const;
const CORE_FNS = ["creditDecision", "cancellationOf", "splitSeatItems", "chargeEntriesOf", "initialAgencyBookingStatus", "agentLedgerEntityId"] as const;
const NEW_CHECKS = ["AgentLedgerEntry_tender_check", "AgentLedgerEntry_reference_check", "AgentLedgerEntry_reasonCode_check", "AgentLedgerEntry_reason_len_check", "AgentLedgerEntry_money_in_check", "AgentLedgerEntry_manual_check", "AgentLedgerEntry_cancel_check", "AgentLedgerEntry_bookingref_check"];
const NEW_INDEX = "AgentLedgerEntry_docs_pending_idx";
const NEW_COLS: [string, string][] = [["tender", "text"], ["reference", "text"], ["receivedAt", "timestamp without time zone"], ["reasonCode", "text"]];
const REASON_CODES = ["RECEIPT_ERROR", "AMOUNT_ERROR", "GOODWILL", "BANK_FEE", "WHT_MANUAL", "OTHER"];
/** §5.2 ห้ามแตะ + ไฟล์ของรอบ a2–a4 (ห้ามแตะระหว่าง a1) */
const FORBIDDEN = [
  ...["refund", "late-payment", "pricing", "pricing-core", "snapshot", "state", "departures", "departures-core", "departure-desk", "products", "capacity", "capacity-core", "capacity-service", "booking-core", "booking-view-core", "money-core",
    "booking", "cancel-departure", "cancel-departure-core", "money", "booking-screens", "manifest", "report-core", "notify", "quota", "agency-booking", "agency-cancel"].map((f) => `${TM}${f}.ts`),
  ...["rates", "rates-core", "accounts", "accounts-core", "identity-core", "tokens", "allotment", "allotment-core", "requests", "entry", "agent-sell", "agent-side", "agent-book"].map((f) => `${AM}${f}.ts`),
  ...["agent-auth", "sellables", "basket", "trips-book", "trips-self-core"].map((f) => `src/lib/platform/${f}.ts`),
  "src/lib/core/settings", "src/lib/core/db.ts", "src/lib/core/scope.ts", "src/lib/core/outbox.ts", "src/lib/core/sellable.ts", "src/lib/staff/levels.ts", // a2 (มติ §14): agency/agent-money*.ts · agency/index.ts · core/permissions.ts ไม่ห้ามแล้ว
  "src/lib/modules/approval", "src/lib/modules/account", "src/lib/modules/pos", "src/lib/payment", "src/lib/outbox-consumers.ts", "src/lib/automation/labels.ts", "src/lib/webhooks/labels.ts",
  "src/app", "src/components", "src/messages", "scripts/trips-fixture.mts", "scripts/seed-trips-qc.mts", "scripts/trips-agency-invariants.mts",
  ...["trips.prisma", "core.prisma", "approval.prisma", "sellable.prisma", "supplier.prisma"].map((f) => `prisma/schema/${f}`),
];
/** §2.1 — ข้อความ migration ของใบ (คำสั่งที่ต้องมี) */
const MIG_MUST: RegExp[] = [
  /ALTER TABLE "AgentLedgerEntry" ADD COLUMN "tender" TEXT/, /ADD COLUMN "reference" TEXT/, /ADD COLUMN "receivedAt" TIMESTAMP\(3\)/, /ADD COLUMN "reasonCode" TEXT/,
  ...NEW_CHECKS.map((n) => new RegExp(`ADD CONSTRAINT "${n}"\\s+CHECK`)),
  new RegExp(`CREATE INDEX "${NEW_INDEX}" ON "AgentLedgerEntry"\\s*\\("tenantId", "unitId", "createdAt"\\)\\s*WHERE "accountDocId" IS NULL AND "kind" IN \\('PAYMENT', 'WALLET_TOPUP', 'REFUND_TO_AGENT'\\)`),
];
/** §2.2 — คิวรีตรวจก่อนลง a1 (ข้อความตามใบทุกตัวอักษร) */
const PREMIG: [string, string][] = [
  ["ledger_rows", `SELECT count(*) FROM "AgentLedgerEntry"`],
  ["money_in_or_manual_rows", `SELECT count(*) FROM "AgentLedgerEntry" WHERE "kind" IN ('PAYMENT','WALLET_TOPUP','REFUND_TO_AGENT','ADJUSTMENT')`],
  ["cancel_no_refs", `SELECT count(*) FROM "AgentLedgerEntry" WHERE "kind" = 'CANCELLATION' AND ("bookingId" IS NULL OR "refEntryId" IS NULL)`],
  ["comm_no_booking", `SELECT count(*) FROM "AgentLedgerEntry" WHERE "kind" IN ('COMMISSION_NETTED','COMMISSION_VAT','WHT_GROSSUP') AND "bookingId" IS NULL`],
  ["reason_gt_120", `SELECT count(*) FROM "AgentLedgerEntry" WHERE "reason" IS NOT NULL AND char_length("reason") > 120`],
  ["balance_nonzero", `SELECT count(*) FROM "AgentBalance" WHERE "balanceSatang" <> 0 OR "lastSeq" <> 0`],
  ["balance_tenant_mismatch(L1)", `SELECT b."agentAccountId" FROM "AgentBalance" b JOIN "AgentAccount" a ON a."id" = b."agentAccountId" WHERE a."tenantId" <> b."tenantId"`],
  ["agency_bookings", `SELECT count(*) FROM "TripBooking" WHERE "collectMode" = 'AGENT' OR "agentAccountId" IS NOT NULL OR "payMethod" IN ('WALLET','CREDIT')`],
  ["items_with_allotment", `SELECT count(*) FROM "TripBookingItem" WHERE "allotmentId" IS NOT NULL`],
  ["commissions", `SELECT count(*) FROM "AgentCommission"`],
  ["payment_holds_agent", `SELECT count(*) FROM "TripHold" WHERE "purpose" = 'PAYMENT' AND "agentAccountId" IS NOT NULL`],
  ["accounts_without_head", `SELECT count(*) FROM "AgentAccount" a LEFT JOIN "AgentBalance" b ON b."agentAccountId" = a."id"
 WHERE a."status" IN ('ACTIVE','SUSPENDED','CLOSED') AND b."agentAccountId" IS NULL`],
  ["trap_credit_method", `SELECT "tenantId", "scope", "scopeId" FROM "SettingValue" WHERE "key" = 'agency.money.paymentMethod' AND "value" = to_jsonb('CREDIT'::text)`],
  ["trap_credit_limit_agent", `SELECT "tenantId", "scopeId" FROM "SettingValue" WHERE "key" = 'agency.money.creditLimit' AND "scope" = 'AGENT'`],
];

// ═══════════════ เลขคิดมือของข้อสอบ (§4.4 · ไม่ import ตัวคิดของผู้สร้าง) ═══════════════
/** ปัดครึ่งขึ้น a·b/c (ค่าไม่ติดลบ) — คิดด้วย bigint */
const hu = (a: number, b: number, c: number): number => { if (c === 0) return 0; const n = BigInt(2) * BigInt(a) * BigInt(b) + BigInt(c); return Number(n / (BigInt(2) * BigInt(c))); };
const CASE = { payable: 820_000, P: 120_000, C: 105_000, Vc: 0, W: 3_150, grossUp: true } as const;
/** ชุด CHARGE (§1.1 · §4.4 ก) — ยอด 0 ⇒ ไม่มีแถว */
function oCharge(x: { payable: number; P: number; C: number; Vc: number; W: number; grossUp: boolean }, b: string, c: string): { kind: string; amountSatang: number; idempotencyKey: string }[] {
  const rows = [
    { kind: "CHARGE", amountSatang: x.payable - x.P, idempotencyKey: `charge:${b}` }, { kind: "CHARGE_PASS_THROUGH", amountSatang: x.P, idempotencyKey: `pt:${b}` },
    { kind: "COMMISSION_NETTED", amountSatang: -x.C, idempotencyKey: `net:${c}` }, { kind: "COMMISSION_VAT", amountSatang: -x.Vc, idempotencyKey: `cvat:${c}` },
    { kind: "WHT_GROSSUP", amountSatang: x.grossUp ? x.W : 0, idempotencyKey: `wht:${c}` }];
  return rows.filter((r) => r.amountSatang !== 0);
}
/** CANCELLATION (§1.7 · §4.4 ง): −(Gr + Pr − Cr − Vcr + Wr) + (A23 ? Ck + Vck − Wk : 0) · WHT เฉพาะ gross-up */
function oCancel(x: { payable: number; P: number; C: number; Vc: number; W: number; grossUp: boolean }, Gr: number, Pr: number, a23: boolean) {
  const base = x.payable - x.P; const W = x.grossUp ? x.W : 0;
  const Cr = base === 0 ? 0 : hu(x.C, Gr, base), Vcr = base === 0 ? 0 : hu(x.Vc, Gr, base), Wr = base === 0 ? 0 : hu(W, Gr, base);
  const Ck = x.C - Cr, Vck = x.Vc - Vcr, Wk = W - Wr;
  const amount = -(Gr + Pr - Cr - Vcr + Wr) + (a23 ? Ck + Vck - Wk : 0);
  return { amount, clawback: a23 ? x.C + x.Vc : Cr + Vcr, status: a23 ? "VOID" : "PENDING", Cr, Wr };
}
/** ตัวตัดสินวงเงิน §1.5 (ของข้อสอบ · รูปผลตามมติ §10 ข้อ 6 ข้อ 7 + §11: warnings[] · WALLET ล้ม limit 0 · PAY_NOW after = ยอดเดิม) */
function oDecide(i: { method: string; b: bigint; R: number; L: number; act: string; overdue: boolean }): Rec {
  const Z0 = BigInt(0);
  if (i.method === "PAY_NOW") return { ok: true, warning: null, warnings: [], afterSatang: i.b, creditLeftSatang: null };
  const after = i.b + BigInt(i.R), L = BigInt(i.L);
  if (i.method === "WALLET") return after <= Z0 ? { ok: true, warning: null, warnings: [], afterSatang: after, creditLeftSatang: -after } : { ok: false, reason: "WALLET_INSUFFICIENT", afterSatang: after, limitSatang: Z0 };
  const over = after > L;
  if (!over && !i.overdue) return { ok: true, warning: null, warnings: [], afterSatang: after, creditLeftSatang: L - after };
  if (i.act === "BLOCK_NEW") return { ok: false, reason: i.overdue ? "OVERDUE" : "CREDIT_LIMIT", afterSatang: after, limitSatang: L };
  const warnings = [...(i.overdue ? ["OVERDUE"] : []), ...(over ? ["CREDIT_LIMIT_EXCEEDED"] : [])];
  return { ok: true, warning: warnings[0], warnings, afterSatang: after, creditLeftSatang: L - after };
}
/** แยกบรรทัด §1.6.1 (ของข้อสอบ) */
type Item = { kind: string; paxTypeId: string; qty: number; unitPriceMinor: number; amountMinor: number; amountSatang: number; vatSatang: number };
function oSplit(items: Item[], qa: number, allot: string): (Item & { allotmentId: string | null })[] {
  const out: (Item & { allotmentId: string | null })[] = []; let left = qa;
  for (const it of items) {
    if (it.kind !== "SEAT" || left <= 0) { out.push({ ...it, allotmentId: null }); continue; }
    if (left >= it.qty) { out.push({ ...it, allotmentId: allot }); left -= it.qty; continue; }
    const k = left; left = 0; const part = (x: number) => hu(x, k, it.qty);
    out.push({ ...it, qty: k, amountMinor: part(it.amountMinor), amountSatang: part(it.amountSatang), vatSatang: part(it.vatSatang), allotmentId: allot });
    out.push({ ...it, qty: it.qty - k, amountMinor: it.amountMinor - part(it.amountMinor), amountSatang: it.amountSatang - part(it.amountSatang), vatSatang: it.vatSatang - part(it.vatSatang), allotmentId: null });
  }
  return out;
}
/** §1.10 + มติ §11 R-1: คีย์กันซ้ำของรายการสมุดต่อท้ายอาร์เรย์ (คำขอหนึ่งใบต่อหนึ่งรายการ) */
const oEntityId = (kind: string, tenantId: string, agentAccountId: string, unitId: string | null, amountSatang: number, reasonCode: string, idempotencyKey: string) =>
  `agl1_${sha256(JSON.stringify(["agency.ledger.v1", kind, tenantId, agentAccountId, unitId ?? "", amountSatang, reasonCode, idempotencyKey]))}`;
/** ตัวจับข้อมูลบุคคล (PDPA · MINOR 10) — ชื่อคน (คำสองคำ) · อีเมล · ตัวอักษรไทย · เบอร์โทรไทยรูป 0X-XXXX-XXXX */
const PII_RE = [/[A-Za-z]{2,}\s+[A-Za-z]{2,}/, /@/, /[\u0E00-\u0E7F]/, /^0[689]\d{8}$/, /^\+?66\d{8,9}$/];
const piiHit = (s: unknown) => typeof s === "string" && PII_RE.some((r) => r.test(s));
const REF_RE = /^[A-Za-z0-9._/-]{4,40}$/;
const refOk = (s: string) => REF_RE.test(s) && /([0-9].*){4}/.test(s);

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
// ═══ พูลของแอปที่ข้อสอบวัดได้ (มติ §11 R-2) — ข้อสอบสร้าง PrismaClient ของแอปเองก่อน import @/lib/core/db (db.ts ใช้ globalThis.prisma ถ้ามี)
//   รูปเดียวกับ db.ts (PrismaPg + transactionOptions 30 วิ / 10 วิ) แต่ส่ง pg.Pool ของข้อสอบเข้า adapter ⇒ บันทึกคำสั่งต่อการเชื่อมต่อ + ลดความจุชั่วคราวได้ · ไม่แตะ src/ ไม่แตะ .env
type QLog = { c: number; sql: string };
const QLOG: QLog[] = [];
let QLOGGING = false, CID = 0, APP_POOL_ERR = "";
const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
appPool.on("connect", (client: pg.PoolClient) => {
  const id = ++CID; const cl = client as unknown as Rec; const orig = (cl.query as AnyFn).bind(client);
  cl.query = (...a: unknown[]) => { if (QLOGGING) { const x = a[0]; QLOG.push({ c: id, sql: typeof x === "string" ? x : String(R(x).text ?? "") }); } return orig(...a); };
});
appPool.on("error", () => undefined);
async function presetAppPrisma(): Promise<void> {
  try {
    const g = globalThis as unknown as { prisma?: unknown };
    if (g.prisma) { APP_POOL_ERR = "มี prisma อยู่ก่อนแล้ว"; return; }
    const PCm = (await import("@prisma/client")) as unknown as Rec, AD = (await import("@prisma/adapter-pg")) as unknown as Rec;
    const adapter = new (AD.PrismaPg as new (p: unknown) => Rec)(appPool);
    if (adapter.externalPool !== appPool) { APP_POOL_ERR = "adapter ไม่รับพูลของข้อสอบ"; return; }
    g.prisma = new (PCm.PrismaClient as new (o: unknown) => unknown)({ adapter, transactionOptions: { timeout: 30_000, maxWait: 10_000 } });
  } catch (e) { APP_POOL_ERR = errMsg(e); }
}
/** ทำ f ขณะพูลแอปมีการเชื่อมต่อว่างได้ไม่เกิน free (จองที่เหลือไว้ · เพดาน max ชั่วคราว) */
async function withAppPoolFree<T>(free: number, f: () => Promise<T>): Promise<T> {
  const P = appPool as unknown as { options: { max: number }; totalCount: number };
  const oldMax = P.options.max; const cap = Math.max(P.totalCount, free); P.options.max = cap; const held: pg.PoolClient[] = [];
  try { for (let i = 0; i < cap - free; i++) held.push(await appPool.connect()); return await f(); }
  finally { for (const h of held) h.release(); P.options.max = oldMax; }
}
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat|Connection terminated/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string, fresh = false) => { if (fresh || !colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
const hasCol = async (t: string, c: string) => (await cols(t)).some((x) => x.column_name === c);
const pgCode = (e: unknown) => String((e as { code?: unknown }).code ?? "");
/** INSERT ของฟิกซ์เจอร์: เติมช่อง NOT NULL ที่ไม่ให้ · strict = false ⇒ ตัดคอลัมน์ที่ยังไม่มี (ก่อน migration) */
async function insertSql(table: string, vals: Rec, strict = false): Promise<{ sql: string; params: unknown[]; id: string }> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  if (!strict) for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  return { sql: `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, params: keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }), id: String(v.id ?? "") };
}
async function insertRow(table: string, vals: Rec, client: pg.Pool | pg.PoolClient = pool, strict = false): Promise<string> { const s = await insertSql(table, vals, strict); await client.query(s.sql, s.params); return s.id; }
async function pgTx<T>(f: (c: pg.PoolClient) => Promise<T>, commit = false): Promise<T> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); const r = await f(c); await c.query(commit ? "COMMIT" : "ROLLBACK"); return r; }
  catch (e) { try { await c.query("ROLLBACK"); } catch { /* */ } throw e; } finally { c.release(); }
}
/** ลำดับคำสั่งใน tx เดียว (savepoint ต่อคำสั่ง) → "<code>:<constraint>" ("" = ผ่าน) · ROLLBACK ทั้งหมด */
async function codesC(steps: (string | [string, Rec])[], commit = false): Promise<string[]> {
  return pgTx(async (c) => {
    const out: string[] = [];
    for (const s of steps) {
      await c.query("SAVEPOINT s");
      try { if (typeof s === "string") await c.query(s); else await insertRow(s[0], s[1], c, true); out.push(""); await c.query("RELEASE SAVEPOINT s"); }
      catch (e) { if (e instanceof AssertFail) throw e; out.push(`${pgCode(e) || errMsg(e)}:${String(R(e).constraint ?? "")}`); await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    return out;
  }, commit);
}
let TENANT_TABLES: string[] = [];
async function loadTenantTables() {
  TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
}
async function purgeLedger(tids: string[]) {
  if (!tids.length) return;
  try { await pgTx(async (c) => { await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) OR "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); }, true); }
  catch (e) { console.log(`  ⚠️ ลบสมุดทดสอบ: ${errMsg(e)}`); }
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  if (!TENANT_TABLES.length) await loadTenantTables();
  await purgeLedger(tids);
  try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  try { await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}
async function dropControlTables() { for (const r of await q<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = current_schema() AND tablename LIKE $1`, [`${CTL_PREFIX}%`])) await pool.query(`DROP TABLE IF EXISTS "${r.t}"`); }
const tenantIds: string[] = [];
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วินาที (สงสัย deadlock/รอล็อกไม่จบ)`)), ms); })]); }
  finally { if (t) clearTimeout(t); }
};

// ═══════════════ ค่าคงที่ L1 L2 L3 L11(ก) (§1.8) ═══════════════
async function ledgerViol(tids: string[]): Promise<string[]> {
  if (!(await cols("AgentLedgerEntry")).length) return [];
  const out: string[] = [];
  for (const r of (await pool.query(AGENCY_BALANCE_DRIFT_SQL, [tids])).rows as Rec[]) out.push(`${String(r.rule)} ${String(r.agentAccountId)} b${String(r.balanceSatang)} Σ${String(r.ledgerSatang)} last${String(r.lastSeq)} max${String(r.maxSeq)} n${String(r.entries)}`);
  for (const r of await q<{ a: string }>(`SELECT b."agentAccountId" AS a FROM "AgentBalance" b JOIN "AgentAccount" a ON a.id = b."agentAccountId" WHERE (a."tenantId" = ANY($1::text[]) OR b."tenantId" = ANY($1::text[])) AND a."tenantId" <> b."tenantId"`, [tids])) out.push(`L1 ${r.a}`);
  for (const r of await q<{ id: string }>(`SELECT e.id FROM "AgentLedgerEntry" e JOIN "AgentAccount" a ON a.id = e."agentAccountId" WHERE (a."tenantId" = ANY($1::text[]) OR e."tenantId" = ANY($1::text[])) AND a."tenantId" <> e."tenantId"`, [tids])) out.push(`L11a ${r.id}`);
  return out;
}
invGuard = ledgerViol;

let exitCode = 1;
const PREMIG_OUT: Record<string, unknown> = {};
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers(); await dropControlTables();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  // ── โมดูล ──
  await presetAppPrisma();
  const TRI = await tryImport("@/lib/modules/trips");
  const CORE = existsSync(join(ROOT, A15_CORE)) ? await tryImport("@/lib/modules/trips/agent-ledger-core") : { mod: null, err: `ไม่มี ${A15_CORE}` };
  const DBI = await tryImport("@/lib/core/db");
  const SETI = await tryImport("@/lib/core/settings");
  const tf = (n: string): AnyFn | null => (typeof TRI.mod?.[n] === "function" ? (TRI.mod[n] as AnyFn) : null);
  const T = (n: string): AnyFn => { const f = tf(n); if (!f) throw new AssertFail(`${NB}: facade trips ไม่มี ${n}${TRI.err ? ` (${TRI.err.slice(0, 80)})` : ""}`); return f; };
  /** ตัวบริสุทธิ์: ส่งออกระดับไฟล์จาก agent-ledger-core.ts (§5.3 "ส่งออกระดับไฟล์ให้ข้อสอบ") */
  const P = (n: string): AnyFn => { const f = CORE.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${NB}: ${A15_CORE} ไม่ส่งออก ${n}${CORE.err ? ` (${CORE.err.slice(0, 80)})` : ""}`); return f as AnyFn; };
  const S = (n: string): AnyFn => { const f = SETI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${n}`); return f as AnyFn; };
  const callP = (f: AnyFn, ...a: unknown[]): Rec => { try { const r = f(...a); return { ok: "RET", value: r }; } catch (e) { const x = R(e); return { ok: "THROW", e: errMsg(e), code: x.code, details: x.details, reason: R(x.details).reason ?? x.reason }; } };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  /** ฟังก์ชัน *InTx ใน tx ของข้อสอบ (tenantDb) · Abort ⇒ {ok:false, code, details} · อื่น ⇒ THROW */
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>, txo: { timeout: number; maxWait: number } = { timeout: 90_000, maxWait: 90_000 }): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId, unitId }));
    const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { const r = await tr.call(db, body, txo); const rr = asRec(r); return rr && "ok" in rr ? rr : { ok: true, value: r }; }
    catch (e) { const x = e as { code?: unknown; details?: unknown; name?: unknown }; return /Abort$/.test(String(x.name ?? "")) || (typeof x.code === "string" && /^[A-Z_]+$/.test(x.code) && !/^P\d/.test(x.code)) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: String(x.code ?? "") }; }
  };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  const reasonOf = (r: Rec) => R(r.details).reason ?? r.reason;
  const codeR = (r: Rec, code: string | string[], what: string, reason?: string | string[]) => {
    const cs = Array.isArray(code) ? code : [code];
    ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`);
    if (reason) { const rs = Array.isArray(reason) ? reason : [reason]; ok(rs.includes(String(reasonOf(r))), `${what}: reason ต้อง ${rs.join("|")} ได้ ${fmt(reasonOf(r))}`); }
  };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม (เขียวก่อนมีงาน)");
  const CTL = `${CTL_PREFIX}${STAMP}`;
  let ctlErr = "";
  try { await pool.query(`CREATE TABLE "${CTL}" (id text PRIMARY KEY, n int NOT NULL DEFAULT 0)`); } catch (e) { ctlErr = errMsg(e); }
  await st("PC-1", "[db] ฐาน qc-trips ต่อได้ · ตาราง AgentLedgerEntry AgentBalance AgentAccount ApprovalRequest ApprovalDecision AuditLog OpsEvent มี · trigger ต่อท้ายอย่างเดียวเปิดอยู่ · สร้างตารางควบคุมได้", async () => {
    for (const t of ["AgentLedgerEntry", "AgentBalance", "AgentAccount", "ApprovalRequest", "ApprovalDecision", "ApprovalPolicy", "AuditLog", "OpsEvent", "TripBooking"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    const tg = await q<{ e: string }>(`SELECT tgenabled AS e FROM pg_trigger WHERE tgrelid = to_regclass('"AgentLedgerEntry"') AND tgname = 'AgentLedgerEntry_append_only' AND NOT tgisinternal`);
    eq(tg.map((x) => x.e), ["O"], "trigger"); ok(!ctlErr, `ตารางควบคุม: ${ctlErr}`);
  });
  await st("PC-2", "[pure] ตัวอย่างคิดมือ §4.4 คิดซ้ำด้วยเลขของข้อสอบ (ก ข ค ง จ) ตรงตัวเลขในใบทุกตัว — ตารางคาดหวังของข้อ C/L ไม่ได้พิมพ์ผิด", () => {
    const ch = oCharge(CASE, "b", "c");
    eq(ch.map((r) => [r.kind, r.amountSatang]), [["CHARGE", 700_000], ["CHARGE_PASS_THROUGH", 120_000], ["COMMISSION_NETTED", -105_000], ["WHT_GROSSUP", 3_150]], "ก ชุด CHARGE");
    eq(ch.reduce((a, r) => a + r.amountSatang, 0), 718_150, "ก Σ = R");
    const d = oDecide({ method: "CREDIT", b: BigInt(8_630_000), R: 718_150, L: 15_000_000, act: "BLOCK_NEW", overdue: false });
    eq([d.afterSatang, d.creditLeftSatang], [BigInt(9_348_150), BigInt(5_651_850)], "ก b/creditLeft (ภาพ 04ค)");
    eq(oDecide({ method: "CREDIT", b: BigInt(14_500_000), R: 718_150, L: 15_000_000, act: "WARN_ONLY", overdue: false }).creditLeftSatang, -BigInt(218_150), "ก WARN creditLeft");
    eq([14_000_000 + 718_150, 14_718_150 + 718_150], [14_718_150, 15_436_300], "ก แข่ง");
    eq([-1_000_000 + 718_150, -281_850 + 718_150], [-281_850, 436_300], "ข WALLET");
    const c50t = oCancel(CASE, 350_000, 120_000, true), c50f = oCancel(CASE, 350_000, 120_000, false);
    eq([c50t.Cr, c50t.Wr, c50t.amount, 718_150 + c50t.amount, c50t.clawback], [52_500, 1_575, -368_150, 350_000, 105_000], "ง 50% A23 จริง");
    eq([c50f.amount, 718_150 + c50f.amount, c50f.clawback], [-419_075, 299_075, 52_500], "ง 50% A23 เท็จ");
    eq([oCancel(CASE, 700_000, 120_000, true).amount, oCancel(CASE, 0, 120_000, true).amount, 718_150 + oCancel(CASE, 0, 120_000, true).amount], [-718_150, -18_150, 700_000], "ง 100% · 0%");
    eq([hu(999_999, 3, 7), 999_999 - hu(999_999, 3, 7), hu(65_420, 3, 7), 65_420 - hu(65_420, 3, 7)], [428_571, 571_428, 28_037, 37_383], "จ แบ่ง k=3/7");
    eq([hu(1, 1, 2), hu(3, 1, 2), hu(5, 1, 4)], [1, 2, 1], "ปัดครึ่งขึ้น (ตัวควบคุมของ hu)");
  });
  await st("PC-3", "[db] ตัวกันต่อท้ายอย่างเดียวของฐานปัจจุบัน: UPDATE/DELETE แถวสมุดที่ commit ⇒ 23001 AGENT_LEDGER_APPEND_ONLY (ข้อความจริงของฐาน) · ลบด้วย GUC ใน tx ได้ (ทางล้างของข้อสอบใช้ได้จริง)", async () => {
    const t = rid("pc3"); const id = rid("e");
    try {
      await insertRow("Tenant", { id: t, name: "a15 ตัวควบคุม", slug: `${SLUG}${STAMP}-pc3`, updatedAt: new Date() });
      await insertRow("AgentLedgerEntry", { id, tenantId: t, agentAccountId: rid("acc"), unitId: rid("u"), seq: 1, kind: "CHARGE", amountSatang: 700_000, bookingKind: "TRIP", bookingId: rid("b"), idempotencyKey: `charge:${hex()}`, actorId: "qc" });
      const errs: string[] = [];
      for (const s of [`UPDATE "AgentLedgerEntry" SET "amountSatang" = 1 WHERE id = '${id}'`, `DELETE FROM "AgentLedgerEntry" WHERE id = '${id}'`]) { try { await pool.query(s); errs.push("ผ่าน"); } catch (e) { errs.push(`${pgCode(e)} ${errMsg(e)}`); } }
      ok(errs.every((x) => x.startsWith("23001") && x.includes("AGENT_LEDGER_APPEND_ONLY")), `ตัวกัน: ${fmt(errs)}`);
    } finally { await cleanupTenants([t]); }
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE id = $1`, [id]))[0]?.n, 0, "ลบด้วย GUC");
  });
  await st("PC-4", "[db] ล็อกสลับลำดับบนตารางควบคุม ⇒ Postgres ตอบ 40P01 (ตัวตรวจ deadlock ของข้อแข่งมองเห็นได้จริง)", async () => {
    ok(!ctlErr, ctlErr); await pool.query(`INSERT INTO "${CTL}" (id) VALUES ('a'), ('b')`);
    const a = await pool.connect(), b = await pool.connect(); const codes: string[] = [];
    try {
      await a.query("BEGIN"); await b.query("BEGIN");
      await a.query(`SELECT 1 FROM "${CTL}" WHERE id = 'a' FOR UPDATE`); await b.query(`SELECT 1 FROM "${CTL}" WHERE id = 'b' FOR UPDATE`);
      const pa = a.query(`SELECT 1 FROM "${CTL}" WHERE id = 'b' FOR UPDATE`).then(() => "ok", (e) => pgCode(e)); await sleep(150);
      const pb = b.query(`SELECT 1 FROM "${CTL}" WHERE id = 'a' FOR UPDATE`).then(() => "ok", (e) => pgCode(e));
      codes.push(...(await withTimer(Promise.all([pa, pb]), 20_000, "PC-4")));
    } finally { await a.query("ROLLBACK").catch(() => undefined); await b.query("ROLLBACK").catch(() => undefined); a.release(); b.release(); }
    ok(codes.includes("40P01") && isDeadlock({ pg: "40P01" }), `ไม่เห็น 40P01: ${codes.join(",")}`);
  });
  await st("PC-5", "[db] ตัวตรวจค่าคงที่ของข้อสอบ (B1 B2 B3 L1 L11ก) จับหัวสมุดปลอมได้ทุกกฎ (แถวดิบในร้านชั่วคราว) · หลังแก้ = ว่าง", async () => {
    const t = rid("pc5"), t2 = rid("pc5b"), a = rid("acc"), b = rid("accb"), c = rid("accc");
    try {
      await insertRow("Tenant", { id: t, name: "a15 pc5", slug: `${SLUG}${STAMP}-pc5`, updatedAt: new Date() }); await insertRow("Tenant", { id: t2, name: "a15 pc5b", slug: `${SLUG}${STAMP}-pc5b`, updatedAt: new Date() });
      for (const x of [a, b, c]) await insertRow("AgentAccount", { id: x, tenantId: t, code: `P${hex(2)}`.toUpperCase(), status: "CLOSED", statusReason: "CLOSED_BY_SHOP", partyId: rid("p"), unitIds: [], legalName: `${IDN_MARK} pc5`, payeeType: "TH_JURISTIC", updatedAt: new Date() });
      const adj = (acc: string, seq: number, amt: number, tenant = t) => insertRow("AgentLedgerEntry", { tenantId: tenant, agentAccountId: acc, unitId: null, seq, kind: "ADJUSTMENT", amountSatang: amt, approvalId: "apfx", reasonCode: "OTHER", reason: "ฟิกซ์เจอร์", idempotencyKey: `fx:${hex()}`, actorId: "qc" });
      await adj(a, 1, 100); await adj(a, 2, 50);
      await insertRow("AgentBalance", { agentAccountId: a, tenantId: t, balanceSatang: 151, lastSeq: 2, updatedAt: new Date() });
      await adj(b, 1, 10);
      await insertRow("AgentBalance", { agentAccountId: c, tenantId: t2, balanceSatang: 0, lastSeq: 0, updatedAt: new Date() });
      const v = await ledgerViol([t]);
      ok(v.some((x) => x.startsWith(`B2_BALANCE_NE_SUM ${a}`)) && v.some((x) => x.startsWith(`B1_NO_BALANCE_ROW ${b}`)) && v.some((x) => x === `L1 ${c}`), `ไม่จับครบ: ${fmt(v)}`);
      await q(`UPDATE "AgentBalance" SET "balanceSatang" = 150, "lastSeq" = 1 WHERE "agentAccountId" = $1`, [a]);
      ok((await ledgerViol([t])).some((x) => x.startsWith(`B3_SEQ ${a}`)), "ไม่จับ B3");
      await adj(c, 1, 5, t2); ok((await ledgerViol([t])).some((x) => x.startsWith("L11a ")), "ไม่จับ L11(ก)");
      await q(`UPDATE "AgentBalance" SET "lastSeq" = 2 WHERE "agentAccountId" = $1`, [a]); await insertRow("AgentBalance", { agentAccountId: b, tenantId: t, balanceSatang: 10, lastSeq: 1, updatedAt: new Date() });
      await q(`UPDATE "AgentBalance" SET "tenantId" = $2, "balanceSatang" = 5, "lastSeq" = 1 WHERE "agentAccountId" = $1`, [c, t]);
      await purgeLedger([t2]); await adj(c, 1, 5);
      eq(await ledgerViol([t, t2]), [], "หลังแก้");
    } finally { await cleanupTenants([t, t2]); }
  });
  await st("PC-6", "ℹ️ scope: [code] ตัวช่วยเลน trips-lane-a15: ตัวควบคุมในตัวผ่าน (ไฟล์ห้ามแตะ/รอบ a2–a4 ⇒ false · เกินงบ 1 ⇒ false · ขอบงบพอดี ⇒ true)", () => scopeInfo("PC-6", () => ok(a15ControlOk(ROOT), "a15ControlOk = false")));
  await st("PC-7", "[code] ตัวจับ PDPA ของข้อสอบ: จับ \"John Smith\" · อีเมล · ไทย · 0812345678 · ไม่จับ \"TRX-2026-1104-8821\" · รูปเลขอ้างอิง §2.1 ของข้อสอบ = CHECK (John Smith/AB12 ตก · TRX ผ่าน)", () => {
    eq(["John Smith", "a@b.co", "สมชาย", "0812345678", "TRX-2026-1104-8821"].map(piiHit), [true, true, true, true, false], "piiHit");
    eq(["John Smith", "AB12", "TRX-2026-1104-8821", "1234"].map(refOk), [false, false, true, true], "refOk");
  });

  // ── ฟิกซ์เจอร์ (ไม่พึ่งของผู้สร้าง) ──
  const tA = rid("ta"), tB = rid("tb"), tJ = rid("tj"), tK = rid("tk"), tR = rid("tr"), tW = rid("tw");
  const uA = rid("ua"), uA2 = rid("ua2"), uB = rid("ub"), uJ = rid("uj"), uK = rid("uk");
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uB]: tB, [uJ]: tJ, [uK]: tK };
  const USR: Record<string, string> = {}; const ACC: Record<string, string> = {};
  let setupErr = "";
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k: string, role: string) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify({}), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; return u;
  };
  const mkAcc = async (k: string, tenant: string, o: { status?: string; unitIds?: string[]; head?: boolean } = {}) => {
    const status = o.status ?? "ACTIVE"; let identityId: string | null = null;
    if (!["CLOSED", "INVITED"].includes(status)) { identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() }); }
    const id = rid(`acc${k}`);
    await insertRow("AgentAccount", { id, tenantId: tenant, identityId, kind: "AGENT", code: `Q${k}${hex(2)}`.toUpperCase().slice(0, 20), status, tierId: null, partyId: rid("party"), unitIds: o.unitIds ?? [], legalName: `${IDN_MARK} บจก. ${k}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false,
      ...(status === "ACTIVE" ? { approvedAt: new Date() } : {}), ...(status === "CLOSED" ? { statusReason: "CLOSED_BY_SHOP" } : {}), updatedAt: new Date() });
    if (o.head !== false) await insertRow("AgentBalance", { agentAccountId: id, tenantId: tenant, updatedAt: new Date() }); // แบบ ensureBalanceInTx ตอนอนุมัติ (accounts.ts:394)
    ACC[k] = id; return id;
  };
  try {
    await loadTenantTables();
    for (const [t, k] of [[tA, "a"], [tB, "b"], [tJ, "j"], [tK, "k"], [tR, "r"], [tW, "w"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A1.5 ${k}`, slug: `${SLUG}${STAMP}-${k}`, updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uB, uJ, uK]) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tA, "s1", "STAFF"); await mkUser(tA, "s2", "STAFF"); await mkUser(tB, "ob", "OWNER"); await mkUser(tJ, "oj", "OWNER"); await mkUser(tK, "ok", "OWNER");
    const own: Record<string, string> = { [tA]: USR.oa, [tB]: USR.ob, [tJ]: USR.oj, [tK]: USR.ok };
    for (const u of [uA, uA2, uB, uJ, uK]) for (const dom of ["trips", "agency"]) {
      const r = R(await S("applyTemplate")(actorOf("OWNER", own[UNIT_TENANT[u]]), { tenantId: UNIT_TENANT[u] }, { unitId: u, domain: dom, templateKey: "DIVE_SHOP", overwrite: "KEEP_CUSTOM" }));
      ok(r.ok === true, `applyTemplate ${dom}: ${fmt(r)}`);
    }
    for (const k of ["PTD", "WAL", "PN", "K2", "RND", "CONC", "IDEM", "IDEM2", "BIG", "INT", "TMM", "RF", "RF2", "RF3", "ADJ", "RD", "MON", "R2", "R3", "R4A", "R4B", "R5"]) await mkAcc(k, tA, { unitIds: [uA, uA2] });
    await mkAcc("NOHEAD", tA, { head: false }); await mkAcc("NH2", tA, { head: false, unitIds: [uA] }); await mkAcc("NH3", tA, { head: false, unitIds: [uA] }); await mkAcc("BB", tB); await mkAcc("BRF", tB);
    // นโยบายอนุมัติของร้าน A (ร้าน B ไม่มี ⇒ autoApproved ⇒ ต้องปฏิเสธ §1.10)
    for (const et of ["agency.ledger.refund", "agency.ledger.adjust"]) await insertRow("ApprovalPolicy", { id: rid("pol"), tenantId: tA, name: `qc ${et}`, entityType: et, active: true, conditionJson: "{}", updatedAt: new Date() });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  await st("PC-8", "[db] ฟิกซ์เจอร์: 4 ร้าน (A B = ค่าคงที่ · J K = กระทบยอด/ปลอม) · หน่วย TRIPS · พนักงาน · บัญชีเอเจนซี่ + หัวสมุด · นโยบายอนุมัติ (A เท่านั้น)", () => ok(!setupErr && ACC.PTD && ACC.BRF, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`));
  await st("PC-9", "[code] พูลของแอปเป็นของข้อสอบ (globalThis.prisma ตั้งก่อน import · adapter รับพูลภายนอก) ⇒ R2-2/R2-3 วัดการเชื่อมต่อของแอปได้จริง", () => {
    ok(!APP_POOL_ERR, APP_POOL_ERR); ok(DBI.mod?.prisma === (globalThis as unknown as { prisma?: unknown }).prisma, "db.ts ไม่ได้ใช้ client ของข้อสอบ");
  });
  INV_TIDS = [tA, tB];

  const NOW = new Date("2027-03-01T03:00:00Z");
  const C = (o: { unit?: string; user?: string; now?: Date; system?: boolean } = {}): Rec => { const u = o.unit ?? uA; return { tenantId: UNIT_TENANT[u], unitId: u, channel: "COUNTER", actor: o.system ? { kind: "SYSTEM", job: "qc" } : { kind: "STAFF", userId: USR[o.user ?? "s1"] }, now: o.now ?? NOW, locale: "th" }; };
  const recv = new Date(NOW.getTime() - HOUR);
  const moneyIn = (kind: "WALLET_TOPUP" | "PAYMENT", amount: number, idk: string, unitId = uA, extra: Rec = {}): Rec => ({ kind, amountSatang: amount, unitId, tender: "TRANSFER", receivedAt: recv, reference: "TRX-2026-1104-8821", idempotencyKey: idk, ...extra });
  /** postAgentLedgerInTx ใน tx ของข้อสอบ (ctx ใดก็ได้) */
  const postCtx = async (acc: string, ctx: Rec, entries: Rec[], txo?: { timeout: number; maxWait: number }): Promise<Rec> => {
    const f = T("postAgentLedgerInTx");
    return inTx(String(ctx.tenantId), String(ctx.unitId), (tx) => f(tx, ctx, { agentAccountId: acc, entries }) as Promise<unknown>, txo);
  };
  const post = async (acc: string, entries: Rec[], o: { unit?: string; user?: string; system?: boolean } = {}): Promise<Rec> => postCtx(acc, C(o), entries);
  /** R-2/R-4: ผู้เรียกจับ error ของตัวเขียนแล้ว commit tx ต่อ (marker ในตารางควบคุมพิสูจน์ว่า commit จริง) */
  const postCatch = async (acc: string, entries: Rec[], marker: string, o: { unit?: string; user?: string } = {}): Promise<Rec> => {
    const f = T("postAgentLedgerInTx"); const ctx = C(o);
    return inTx(String(ctx.tenantId), String(ctx.unitId), async (tx) => {
      let caught: Rec | null = null, value: unknown = null;
      try { value = await f(tx, ctx, { agentAccountId: acc, entries }); } catch (e) { const x = R(e); caught = { code: x.code, reason: R(x.details).reason, field: R(x.details).field, msg: errMsg(e) }; }
      await (tx as { $executeRawUnsafe: (q0: string, ...a: unknown[]) => Promise<unknown> }).$executeRawUnsafe(`INSERT INTO "${CTL}" (id) VALUES ($1)`, marker);
      return { ok: true, caught, value };
    });
  };
  const markerN = async (m: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${CTL}" WHERE id = $1`, [m]))[0]?.n ?? -1;
  const purgeIds = async (ids: string[]) => pgTx(async (c) => { await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE id = ANY($1::text[])`, [ids]); }, true);
  /** รอจนมี backend รอล็อก transactionid ของ tx ฟิกซ์เจอร์ (ยืนยันว่าตัวเขียนถูกแทรกกลางจริง ไม่ใช่มาทีหลัง) */
  const waitBlockedOn = async (xid: string, ms = 30_000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const n = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted AND locktype = 'transactionid' AND transactionid::text = $1`, [xid]))[0]?.n ?? 0; if (n > 0) return true; await sleep(100); } return false; };
  const rowsOf = async (acc: string) => q<Rec>(`SELECT * FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1 ORDER BY seq`, [acc]);
  const headOf = async (acc: string) => (await q<Rec>(`SELECT "tenantId", "balanceSatang"::text AS b, "lastSeq", version FROM "AgentBalance" WHERE "agentAccountId" = $1`, [acc]))[0] ?? null;
  const countRows = async (acc: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1`, [acc]))[0]?.n ?? -1;
  const needCols = async () => { if (!(await hasCol("AgentLedgerEntry", "tender"))) throw new AssertFail(`${NB}: migration ${A15_MIGRATION} ยังไม่ลงฐานนี้ (ไม่มีคอลัมน์ tender)`); };

  // ═══════════════ Q คิวรีก่อนลง §2.2 ═══════════════
  section("Q", "คิวรีตรวจก่อนลง a1 (§2.2 · อ่านอย่างเดียว · ฐาน QC ของเลนนี้)");
  await st("Q-1", "[db] คิวรี §2.2 ทั้ง 14 บรรทัดเป็น SQL ที่รันได้บนสคีมาปัจจุบัน (ใน tx READ ONLY) · จดตัวเลขลงผล (PREMIG)", async () => {
    const bad: string[] = [];
    await pgTx(async (c) => {
      await c.query("SET TRANSACTION READ ONLY");
      for (const [n, sql] of PREMIG) { await c.query("SAVEPOINT p"); try { const r = await c.query(sql); PREMIG_OUT[n] = /^SELECT count/.test(sql) ? Number(R(r.rows[0]).count) : r.rows.length; await c.query("RELEASE SAVEPOINT p"); } catch (e) { bad.push(`${n}: ${pgCode(e)} ${errMsg(e)}`); await c.query("ROLLBACK TO SAVEPOINT p"); } }
    });
    INFO.push(`PREMIG ${JSON.stringify(PREMIG_OUT)}`); console.log(`  PREMIG ${JSON.stringify(PREMIG_OUT)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("Q-2", "[db] ตัวควบคุมของคิวรีกับดัก (§2.2 สองบรรทัดท้าย): บัญชีที่ตั้ง A11 = CREDIT แต่ไม่มี A13 ชั้น AGENT ⇒ คิวรีแรกเห็น คิวรีที่สองไม่เห็น (tx ROLLBACK)", async () => {
    ok(ACC.PTD, "ไม่มีฟิกซ์เจอร์");
    const r = await pgTx(async (c) => {
      await insertRow("SettingValue", { id: rid("sv"), tenantId: tJ, key: "agency.money.paymentMethod", scope: "AGENT", scopeId: "trapacc", value: JSON.stringify("CREDIT"), updatedAt: new Date() }, c);
      const a = (await c.query(PREMIG[12][1])).rows.filter((x) => R(x).tenantId === tJ).length, b = (await c.query(PREMIG[13][1])).rows.filter((x) => R(x).tenantId === tJ).length;
      return [a, b];
    });
    eq(r, [1, 0], "[เห็นใน CREDIT, เห็นใน creditLimit]");
  });

  // ═══════════════ S ขอบเขต / ตัวเขียนเดียว ═══════════════
  section("S", "ขอบเขตไฟล์ · งบ · ตัวเขียนเดียว · facade · งาน (§2.6 §5.1 §5.2)");
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim() || tip;
  const same = (f: string) => !!tip && git(["diff", "--name-only", tip, "--", f]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", f]).trim() === "" && git(["ls-files", "--", f]).trim() !== "";
  const changedFiles = (paths: string[]) => [...new Set([...git(["diff", "--name-only", BASE, "--", ...paths]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...paths]).split("\n")].filter(Boolean))]
    .filter((f) => !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f));
  const numstat = (f: string): [number, number] => {
    const ns = git(["diff", "--numstat", BASE, "--", f]).trim().split(/\s+/);
    if (ns[0]) return [Number(ns[0]), Number(ns[1] || 0)];
    return existsSync(join(ROOT, f)) && git(["ls-files", "--", f]).trim() === "" ? [read(f).split("\n").length, 0] : [0, 0];
  };
  const src = (f: string) => stripComments(read(f));
  const srcFiles = (dir: string): string[] => { const d = join(ROOT, dir); return existsSync(d) ? readdirSync(d, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`) : []; };
  const writerSrc = () => { const s = src(A15_WRITER); if (!s) throw new AssertFail(`${NB}: ไม่มี ${A15_WRITER}`); return s; };
  await st("S-1", `ℹ️ scope: [code] ไฟล์ที่แตะ (prisma/ src/ scripts/) ⊆ ตาราง a1 (§2.6) + ข้อสอบ ORACLE-EDIT (เทียบ merge-base ${BASE.slice(0, 9)}) · งบบรรทัดพิมพ์เป็นข้อมูล (TRIPS-PROCESS-LEAN §2)`, () => scopeInfo("S-1", () => {
    ok(BASE, "ไม่มี session/trips"); ok(a15ControlOk(ROOT), "ตัวควบคุมตัวช่วยเลน");
    const allowed = new Set([...[...A15_FILES, ...A15A2_FILES].flatMap(([fs]) => [...fs]), ...A15A3_FILES, ...A15A3B_FILES, ...A15A4_FILES]); /* ORACLE-EDIT A1.5a4 รอบ 1 */ /* ORACLE-EDIT A1.5a3b รอบ 1 · ORACLE-EDIT A1.5a3 รอบ 1: ไฟล์ a3 อยู่บนเลนเดียวกัน */ // รอบ a2 อยู่บนเลนเดียวกัน (ตาราง a2 §2.6 + มติ §14 ข้อ 10)
    const bad = changedFiles(["prisma", "src", "scripts", "next.config.ts", "package.json"]).filter((f) => !allowed.has(f) && !A15_ORACLE.includes(f));
    ok(bad.length === 0, `แตะไฟล์นอกขอบเขต: ${bad.slice(0, 6).join(", ")}`);
    // TRIPS-PROCESS-LEAN §2: งบบรรทัด = ข้อมูล ไม่ใช่ด่าน (พิมพ์อย่างเดียว)
    const bud: string[] = [];
    for (const [fs, maxDel, maxAdd] of A15_FILES) { let a = 0, d = 0; for (const f of fs) { if (same(f)) continue; const [x, y] = numstat(f); a += x; d += y; } bud.push(`${fs.map((f) => f.split("/").pop()).join("+")} +${a}/−${d} (งบ +${maxAdd}/−${maxDel})${a > maxAdd || d > maxDel ? " เกิน" : ""}`); }
    INFO.push(`S-1 งบบรรทัด (ข้อมูล): ${bud.join(" · ")}`);
  }));
  await st("S-2", "ℹ️ scope: [code] ไฟล์ห้ามแตะ §5.2 + ไฟล์ของรอบ a2–a4 (booking · cancel-departure · money · agency/* · permissions · labels · จอ · prisma อื่น · ฟิกซ์เจอร์) ไม่เปลี่ยน", () => scopeInfo("S-2", () => {
    const bad = changedFiles(FORBIDDEN); ok(bad.length === 0, `แตะ: ${bad.slice(0, 6).join(", ")}`);
  }));
  const WRITE_SQL = /(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+"(AgentLedgerEntry|AgentBalance)"/;
  const ORM_LEDGER = /\bagentLedgerEntry\s*\.\s*(create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany)\s*\(/;
  const ORM_BAL = /\bagentBalance\s*\.\s*(update|updateMany|upsert|delete|deleteMany)\s*\(/;
  const ORM_BAL_CREATE = /\bagentBalance\s*\.\s*(create|createMany|createManyAndReturn)\s*\(/;
  await st("S-3", "[code] ตัวเขียนเดียว (§5.1): SQL INSERT/UPDATE/DELETE \"AgentLedgerEntry\"/\"AgentBalance\" มีเฉพาะ trips/agent-ledger.ts · ORM agentLedgerEntry.create/update/upsert/delete* ไม่มีทั้ง src/ · agentBalance.update/upsert/delete* ไม่มี · agentBalance.create* เฉพาะ agency/accounts.ts (เดิม) · ตัวควบคุม: regex จับตัวอย่างได้", () => {
    eq([WRITE_SQL.test(`INSERT INTO "AgentLedgerEntry" (`), WRITE_SQL.test(`UPDATE "AgentBalance" SET`), ORM_LEDGER.test("tx.agentLedgerEntry.create({"), ORM_BAL.test("db.agentBalance.upsert ("), WRITE_SQL.test(`SELECT * FROM "AgentBalance"`)], [true, true, true, true, false], "ตัวควบคุม regex");
    ok(WRITE_SQL.test(writerSrc()), `${NB}: agent-ledger.ts ยังไม่มีคำสั่งเขียนสมุด`);
    const bad: string[] = [];
    for (const f of srcFiles("src")) {
      const s = src(f);
      if (f !== A15_WRITER && WRITE_SQL.test(s)) bad.push(`${f}: SQL`);
      if (ORM_LEDGER.test(s)) bad.push(`${f}: ORM agentLedgerEntry`);
      if (ORM_BAL.test(s)) bad.push(`${f}: ORM agentBalance`);
      if (f !== AM + "accounts.ts" && ORM_BAL_CREATE.test(s)) bad.push(`${f}: ORM agentBalance.create`);
    }
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("S-4", "[code] หัว trips/agent-ledger.ts มีข้อห้าม 🔴 + ตารางเจ้าของคำสั่ง §5.1 (AgentLedgerEntry AgentBalance AgentCommission SellBasket AuditLog) · ไม่ import/เรียก prisma ดิบ (F5 +0) · ไม่ import agency", () => {
    writerSrc(); const head = read(A15_WRITER).slice(0, 3000);
    for (const n of ["🔴", "AgentLedgerEntry", "AgentBalance", "AgentCommission", "SellBasket", "AuditLog"]) ok(head.includes(n), `หัวไฟล์ไม่มี ${n}`);
    const s = writerSrc();
    ok(!/import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s*["']@\/lib\/core\/db["']/.test(s) && !/\bprisma\s*\.\s*\$?\w+/.test(s), "ใช้ prisma ดิบ (F5)");
    ok(!/from\s*["']@\/lib\/modules\/agency/.test(s), "import agency");
  });
  await st("S-5", "[code] trips/agent-ledger-core.ts บริสุทธิ์: import ได้เฉพาะ zod · `import type` · ไฟล์บริสุทธิ์ของ trips (money-math) — ไม่มี db/settings/approval/ops/node:fs", () => {
    const s = read(A15_CORE); ok(s, `${NB}: ไม่มี ${A15_CORE}`);
    const imps = [...s.matchAll(/^\s*import\s+(type\s+)?[^;]*?from\s*["']([^"']+)["']/gm)].filter((m) => !m[1]).map((m) => m[2]);
    const bad = imps.filter((p) => !(p === "zod" || p === "node:crypto" || /^\.\/(money-math|[\w-]*-core)$/.test(p)));
    ok(bad.length === 0, `import ต้องห้าม: ${bad.join(", ")}`);
  });
  await st("S-6", "[code] ไม่มีเส้น import ใหม่: trips ไม่ import agency · agent-ledger.ts import ได้เฉพาะ ./* · @/lib/core/{db,ops,errors} · @/lib/modules/approval (เส้น trips→approval เดิม) · @prisma/client · zod · node:crypto", () => {
    const s = read(A15_WRITER); ok(s, `${NB}: ไม่มี ${A15_WRITER}`);
    const tImp = srcFiles("src/lib/modules/trips").filter((f) => /from\s*["']@\/lib\/modules\/agency/.test(src(f))); eq(tImp, [], "trips import agency");
    const imps = [...s.matchAll(/^\s*import\s+(type\s+)?[^;]*?from\s*["']([^"']+)["']/gm)].filter((m) => !m[1]).map((m) => m[2]);
    const bad = imps.filter((p) => !(/^\.\//.test(p) || /^@\/lib\/core\/(db|ops|errors)$/.test(p) || p === "@/lib/modules/approval" || /^@prisma\/client/.test(p) || /^@\/generated\/prisma/.test(p) || p === "zod" || p === "node:crypto"));
    ok(bad.length === 0, `import นอกรายการ: ${bad.join(", ")}`);
  });
  await st("S-7", "[code] facade trips: บล็อก \"// TRIPS A1.5 ▸\" ส่งออก 5 ฟังก์ชัน a1 (§5.3) · ไม่ export * · ไม่ส่งออกตัวเขียนชนิดของการจอง (ชื่อที่มี Charge/Cancellation/Commission + InTx)", () => {
    const idx = read(IDX); ok(/\/\/ TRIPS A1\.5 ▸/.test(idx), `${NB}: ไม่มีบล็อก TRIPS A1.5 ใน trips/index.ts`);
    const miss = A1_TRIPS_FNS.filter((n) => !tf(n)); ok(miss.length === 0, `${NB}: facade ขาด ${miss.join(", ")}`);
    ok(!/export\s+\*\s+from/.test(src(IDX)), "export *");
    const leak = Object.keys(TRI.mod ?? {}).filter((n) => /(Charge|Cancellation|Commission)\w*InTx$/.test(n)); eq(leak, [], "ตัวเขียนชนิดของการจองหลุดออก facade");
  });
  await st("S-8", "[code] งาน: minute-jobs ลง \"agency.ledgerReconcile\" everyMinutes 1440 + vpsOnly + เรียก runAgentLedgerReconcile · jobs.ts runAgentLedgerReconcile ไม่มีคำสั่งเขียนสมุด/หัวสมุด · เรียงตาม id (มติ §11 R-6 · ไม่ใช้ md5 แล้ว) · ชุด 200 · FOR SHARE (ตรวจซ้ำใต้ล็อกก่อนรายงาน §4.1) · ตรวจซ้ำล้ม ⇒ logOps WARN · กันรายงานซ้ำต่อวัน (opsEvent)", () => {
    const m = src(MJ); const k = m.indexOf(`"agency.ledgerReconcile"`); ok(k >= 0, `${NB}: minute-jobs ไม่มี agency.ledgerReconcile`);
    const blk = m.slice(Math.max(0, k - 300), k + 1200); ok(/everyMinutes:\s*1440\b/.test(blk) && /vpsOnly:\s*true/.test(blk) && /runAgentLedgerReconcile/.test(blk), "ไม่ใช่ 1440/vpsOnly/runAgentLedgerReconcile");
    const j = src(JOBS); const i = j.indexOf("export async function runAgentLedgerReconcile"); ok(i >= 0, `${NB}: jobs.ts ไม่มี runAgentLedgerReconcile`);
    const body = j.slice(i).split(/\nexport async function /)[0];
    ok(!WRITE_SQL.test(body) && !ORM_LEDGER.test(body) && !ORM_BAL.test(body) && !ORM_BAL_CREATE.test(body), "งานกระทบยอดเขียนสมุด/หัวสมุด");
    ok(/ORDER BY a\."id"/.test(body) && /\b200\b|SWEEP_PAGE_SIZE/.test(body) && /FOR SHARE/.test(body) && /opsEvent/.test(body) && /logOps\(\s*"WARN"/.test(body), "เรียงตาม id/200/FOR SHARE/opsEvent/WARN ไม่ครบ (มติ §11 R-6)");
  });
  await st("S-9", `[code] migration ${A15_MIGRATION}: มีทุกคำสั่งของ §2.1 (4 คอลัมน์ · CHECK 8 · ดัชนี) · ไม่มี DROP/UPDATE/DELETE/NOT VALID/CONCURRENTLY/ALTER COLUMN/SET NOT NULL · ℹ️ scope: ไม่มี migration อื่นใหม่`, async () => {
    const s = read(A15_MIGRATION); ok(s, `${NB}: ยังไม่มี ${A15_MIGRATION}`);
    const body = s.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
    const miss = MIG_MUST.filter((r) => !r.test(body)); ok(miss.length === 0, `ขาด: ${miss.map((r) => r.source.slice(0, 60)).join(" | ")}`);
    ok(!/\bDROP\b|\bUPDATE\s+"|\bDELETE\b|NOT VALID|CONCURRENTLY|ALTER COLUMN|SET NOT NULL/i.test(body), "มีคำสั่งนอก §2.1");
    await scopeInfo("S-9", () => eq(changedFiles(["prisma/migrations"]).filter((f) => f !== A15_MIGRATION), [], "migration อื่น")); // TRIPS-PROCESS-LEAN §2 (แยกข้อ): "ไม่มี migration อื่นใหม่เทียบ merge-base" = diff ⇒ ข้อมูล · เนื้อ migration ของใบยังเป็นด่าน
  });
  await st("S-10", "[code] agency.prisma model AgentLedgerEntry: tender/reference/reasonCode String? · receivedAt DateTime? · ไม่มี Json · คอมเมนต์ SQL มือระบุ CHECK 8 ชื่อ + ดัชนี docs_pending", () => {
    const ag = read("prisma/schema/agency.prisma"); const m = /model AgentLedgerEntry \{([\s\S]*?)\n\}/.exec(ag); ok(m, "หา model ไม่เจอ");
    const body = m![1];
    const f = (n: string, t: string) => new RegExp(`\\n\\s*${n}\\s+${t}\\?(\\s|$)`).test(body);
    ok(f("tender", "String") && f("reference", "String") && f("receivedAt", "DateTime") && f("reasonCode", "String"), `${NB}: model ยังไม่มี 4 ช่อง`);
    ok(!/\bJson\b/.test(body), "มี Json (ตัวกันเทียบทั้งแถว)");
    const pre = ag.slice(Math.max(0, ag.indexOf("model AgentLedgerEntry {") - 3000), ag.indexOf("model AgentLedgerEntry {"));
    const missC = [...NEW_CHECKS, NEW_INDEX].filter((n) => !pre.includes(n.replace(/^AgentLedgerEntry_/, "")) && !pre.includes(n)); ok(missC.length === 0, `คอมเมนต์ SQL มือขาด: ${missC.join(", ")}`);
  });

  // ═══════════════ M migration (หลังลงฐาน) ═══════════════
  section("M", "migration a1 บนฐาน (§2.1 · §7.1 M)");
  const ledgerRow = (o: Rec): Rec => ({ id: rid("e"), tenantId: tJ, agentAccountId: rid("a"), seq: 1, currency: "THB", idempotencyKey: `m:${hex()}`, actorId: "qc", ...o });
  const refsOf = (kind: string): Rec => {
    const bk = { bookingKind: "TRIP", bookingId: rid("b"), unitId: uJ };
    if (["CHARGE", "CHARGE_PASS_THROUGH"].includes(kind)) return bk;
    if (["COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP"].includes(kind)) return { ...bk, commissionId: rid("c") };
    if (kind === "CANCELLATION") return { ...bk, refEntryId: rid("re") };
    if (["PAYMENT", "WALLET_TOPUP"].includes(kind)) return { unitId: uJ, tender: "TRANSFER", receivedAt: recv };
    if (kind === "REFUND_TO_AGENT") return { unitId: uJ, tender: "TRANSFER", receivedAt: recv, approvalId: rid("ap"), reasonCode: "OTHER" };
    if (kind === "ADJUSTMENT") return { approvalId: rid("ap"), reasonCode: "OTHER", reason: "ปรับยอดตามใบแจ้ง" };
    return {};
  };
  const okRow = (kind: string, amt: number, extra: Rec = {}): [string, Rec] => ["AgentLedgerEntry", ledgerRow({ kind, amountSatang: amt, ...refsOf(kind), ...extra })];
  await st("M-1", "[db] 4 คอลัมน์ใหม่: tender text · reference text · receivedAt timestamp(3) · reasonCode text · nullable ทั้งหมด ไม่มี default · migration ลงฐาน (_prisma_migrations finished ไม่ rollback)", async () => {
    await needCols(); const c = await cols("AgentLedgerEntry", true);
    for (const [n, t] of NEW_COLS) { const x = c.find((y) => y.column_name === n); ok(x, `ไม่มี ${n}`); eq([x!.data_type, x!.is_nullable, x!.column_default], [t, "YES", null], n); }
    const r = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE migration_name = '20270203000000_agency_a15' AND finished_at IS NOT NULL AND rolled_back_at IS NULL`); eq(r[0]?.n, 1, "_prisma_migrations");
  });
  await st("M-2", "[db] CHECK 8 ชื่อมีจริง (pg_constraint · validated) · ดัชนี docs_pending = btree (tenantId, unitId, createdAt) WHERE accountDocId IS NULL AND kind IN (PAYMENT, WALLET_TOPUP, REFUND_TO_AGENT)", async () => {
    await needCols();
    const cs = await q<{ n: string; v: boolean }>(`SELECT conname AS n, convalidated AS v FROM pg_constraint WHERE conrelid = to_regclass('"AgentLedgerEntry"') AND contype = 'c'`);
    const miss = NEW_CHECKS.filter((n) => !cs.some((c) => c.n === n && c.v)); ok(miss.length === 0, `ไม่มี/ไม่ validated: ${miss.join(", ")}`);
    const ix = (await q<{ d: string }>(`SELECT indexdef AS d FROM pg_indexes WHERE schemaname = current_schema() AND indexname = $1`, [NEW_INDEX]))[0]?.d ?? "";
    ok(/USING btree \("tenantId", "unitId", "createdAt"\) WHERE \(\("accountDocId" IS NULL\) AND \(kind = ANY \(ARRAY\['PAYMENT'::text, 'WALLET_TOPUP'::text, 'REFUND_TO_AGENT'::text\]\)\)\)/.test(ix), `ดัชนี: ${ix || "ไม่มี"}`);
  });
  await st("M-3", "[db] reference CHECK (PDPA · MINOR 10): \"John Smith\" · \"AB12\" · \"a.b@mail.co\" · 41 ตัว ⇒ 23514 reference_check · \"TRX-2026-1104-8821\" · \"1234\" ผ่าน", async () => {
    await needCols();
    const r = await codesC(["John Smith", "AB12", "a.b@mail.co", `A${"1".repeat(40)}`, "TRX-2026-1104-8821", "1234"].map((ref) => okRow("PAYMENT", -100, { reference: ref })));
    const RC = "23514:AgentLedgerEntry_reference_check"; eq(r, [RC, RC, RC, RC, "", ""], "ผล");
    const phone = await codesC([okRow("PAYMENT", -100, { reference: "0812345678" })]);
    INFO.push(`M-3: reference "0812345678" (รูปเบอร์มือถือ) ⇒ ${phone[0] || "ผ่าน CHECK"} — CHECK §2.1 ไม่กันเบอร์โทร (ข้อถามผู้คุม · PDPA)`);
  });
  await st("M-4", "[db] reasonCode นอกรายการ ⇒ 23514 reasonCode_check · ทั้ง 6 รหัสผ่าน · reason 121 ตัว ⇒ 23514 reason_len_check · 120 ตัวผ่าน · tender นอกรายการ ⇒ tender_check · 4 ค่าผ่าน", async () => {
    await needCols();
    const r = await codesC([okRow("ADJUSTMENT", 5, { reasonCode: "FOO" }), ...REASON_CODES.map((rc) => okRow("ADJUSTMENT", 5, { reasonCode: rc })), okRow("ADJUSTMENT", 5, { reason: "ก".repeat(121) }), okRow("ADJUSTMENT", 5, { reason: "ก".repeat(120) }),
      okRow("PAYMENT", -5, { tender: "CARD" }), ...["CASH", "TRANSFER", "PROMPTPAY", "CHEQUE"].map((t) => okRow("PAYMENT", -5, { tender: t }))]);
    eq(r, ["23514:AgentLedgerEntry_reasonCode_check", ...REASON_CODES.map(() => ""), "23514:AgentLedgerEntry_reason_len_check", "", "23514:AgentLedgerEntry_tender_check", "", "", "", ""], "ผล");
  });
  await st("M-5", "[db] money_in_check: PAYMENT/WALLET_TOPUP/REFUND_TO_AGENT ไม่มี tender · ไม่มี receivedAt · ไม่มี unitId ⇒ 23514 money_in_check (9 กรณี) · ครบ ⇒ ผ่าน", async () => {
    await needCols();
    const steps: [string, Rec][] = [], want: string[] = [];
    for (const k of ["PAYMENT", "WALLET_TOPUP", "REFUND_TO_AGENT"]) { for (const miss of ["tender", "receivedAt", "unitId"]) { steps.push(okRow(k, k === "REFUND_TO_AGENT" ? 5 : -5, { [miss]: null })); want.push("23514:AgentLedgerEntry_money_in_check"); } steps.push(okRow(k, k === "REFUND_TO_AGENT" ? 5 : -5)); want.push(""); }
    eq(await codesC(steps), want, "ผล");
  });
  await st("M-6", "[db] manual_check: REFUND_TO_AGENT/ADJUSTMENT ไม่มี approvalId หรือไม่มี reasonCode ⇒ 23514 manual_check · cancel_check: CANCELLATION ไม่มี refEntryId / ไม่มี bookingId ⇒ cancel_check · bookingref_check: NETTED/VAT/WHT_GROSSUP ไม่มี bookingId ⇒ bookingref_check", async () => {
    await needCols();
    const nb = { bookingKind: null, bookingId: null };
    const r = await codesC([okRow("REFUND_TO_AGENT", 5, { approvalId: null }), okRow("REFUND_TO_AGENT", 5, { reasonCode: null }), okRow("ADJUSTMENT", 5, { reasonCode: null }),
      okRow("CANCELLATION", -5, { refEntryId: null }), okRow("CANCELLATION", -5, nb),
      okRow("COMMISSION_NETTED", -5, nb), okRow("COMMISSION_VAT", -5, nb), okRow("WHT_GROSSUP", 5, nb)]);
    const M = "23514:AgentLedgerEntry_manual_check", CX = "23514:AgentLedgerEntry_cancel_check", BR = "23514:AgentLedgerEntry_bookingref_check";
    eq(r, [M, M, M, CX, CX, BR, BR, BR], "ผล");
  });
  await st("M-7", "[db] เครื่องหมายต่อชนิด (§1.1 ตารางของข้อสอบ) = CHECK ของฐาน: 10 ชนิดที่ใบนี้เขียน × {+100, −100, 0} · ยอด 0 ทุกชนิด ⇒ sign_check (ไม่มีแถว)", async () => {
    await needCols();
    const steps: [string, Rec][] = [], want: string[] = [];
    for (const k of [...SIGN_POS, ...SIGN_NEG, ...SIGN_ANY]) for (const amt of [100, -100, 0]) {
      steps.push(okRow(k, amt)); const okSign = amt !== 0 && (SIGN_ANY.includes(k) || (SIGN_POS.includes(k) ? amt > 0 : amt < 0)); want.push(okSign ? "" : "23514:AgentLedgerEntry_sign_check");
    }
    eq(await codesC(steps), want, "ผล");
  });
  await st("M-8", "[db] ตัวกันเดิมคุมคอลัมน์ใหม่: แถวที่ commit แล้ว UPDATE tender/reference/receivedAt/reasonCode (ตั้งจาก null หรือเปลี่ยนค่า) ⇒ 23001 · ตัวควบคุม: ตั้ง accountDocId จาก null ครั้งเดียวได้", async () => {
    await needCols();
    const pay = ledgerRow({ kind: "PAYMENT", amountSatang: -100, ...refsOf("PAYMENT"), reference: "TRX-0001" });
    const ins = async (row: Rec) => { const s = await insertSql("AgentLedgerEntry", row, true); await pool.query(s.sql, s.params); };
    try { await ins(pay); } catch (e) { throw new AssertFail(`ฟิกซ์เจอร์ PAYMENT: ${errMsg(e)}`); }
    const out: string[] = [];
    for (const set of [`"tender" = 'CASH'`, `"reference" = 'TRX-0002'`, `"receivedAt" = now()`, `"reasonCode" = 'OTHER'`, `"tender" = NULL`]) { try { await pool.query(`UPDATE "AgentLedgerEntry" SET ${set} WHERE id = $1`, [pay.id]); out.push("ผ่าน"); } catch (e) { out.push(pgCode(e)); } }
    eq(out, ["23001", "23001", "23001", "23001", "23001"], "UPDATE คอลัมน์ใหม่");
    await pool.query(`UPDATE "AgentLedgerEntry" SET "accountDocId" = 'doc1' WHERE id = $1`, [pay.id]);
  });
  await st("M-9", "[db] Prisma ไม่ drift: `prisma migrate diff` ฐาน→schema ไม่มีคำสั่งที่แตะ AgentLedgerEntry (รวม DROP INDEX ของดัชนี partial docs_pending — ผลจริงรอบผู้สร้าง r1: ไม่มี · มติ §10 ข้อ 15)", async () => {
    await needCols();
    const r = spawnSync(join(ROOT, "node_modules/.bin/prisma"), ["migrate", "diff", "--from-config-datasource", "prisma.config.ts", "--to-schema", "prisma/schema", "--script"], { cwd: ROOT, env: process.env, encoding: "utf8", timeout: 600_000, maxBuffer: 64 * 1024 * 1024 });
    ok(r.status === 0, `diff ล้ม exit=${r.status}: ${(r.stderr ?? "").slice(-200)}`);
    const sts = (r.stdout ?? "").replace(/--[^\n]*/g, "").split(";").map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean).filter((s) => /"AgentLedgerEntry/.test(s));
    eq(sts, [], "drift");
  });

  // ═══════════════ C บริสุทธิ์ ═══════════════
  section("C", "ตัวบริสุทธิ์ agent-ledger-core (§1.5 §1.6.1 §1.7 §1.10 §4.4)");
  const decide = (method: string, b: bigint, R0: number, L: number, act: string, overdue = false): Rec => {
    const r = callP(P("creditDecision"), { method, balanceSatang: b, remitSatang: R0, creditLimitSatang: L, overLimitAction: act, overdue });
    ok(r.ok === "RET", `creditDecision throw: ${fmt(r)}`); return R(r.value);
  };
  /** เทียบผลกับตัวตัดสินของข้อสอบ — ทั้ง object (มติ §10 ข้อ 6 ข้อ 7 · §11) */
  const decideEq = (method: string, b: bigint, R0: number, L: number, act: string, overdue: boolean, what: string) => {
    const got = decide(method, b, R0, L, act, overdue); eq(got, oDecide({ method, b, R: R0, L, act, overdue }), what); return got;
  };
  await st("C-1", "[pure] creditDecision CREDIT × {BLOCK_NEW, WARN_ONLY}: ปกติ · b+R = L พอดี (ok · creditLeft 0) · L+1 · L = 0 · ยอดติดลบ (−718,150 + R = 0 ≤ L 0 ⇒ ok · −500,000 ⇒ เกิน) — ผล bigint ตรงตัวตัดสินของข้อสอบ", () => {
    for (const act of ["BLOCK_NEW", "WARN_ONLY"]) {
      decideEq("CREDIT", BigInt(8_630_000), 718_150, 15_000_000, act, false, `${act} ปกติ`);
      eq(decideEq("CREDIT", BigInt(14_281_850), 718_150, 15_000_000, act, false, `${act} พอดี`).creditLeftSatang, BigInt(0), "พอดี creditLeft");
      decideEq("CREDIT", BigInt(14_281_851), 718_150, 15_000_000, act, false, `${act} เกิน 1`);
      decideEq("CREDIT", BigInt(0), 718_150, 0, act, false, `${act} L=0`);
      decideEq("CREDIT", -BigInt(718_150), 718_150, 0, act, false, `${act} ติดลบพอดี`);
      decideEq("CREDIT", -BigInt(500_000), 718_150, 0, act, false, `${act} ติดลบไม่พอ`);
    }
  });
  await st("C-2", "[pure] creditDecision ค้างเกินกำหนด: BLOCK_NEW ⇒ OVERDUE แม้ยังไม่เกิน · ทั้งค้างและเกิน ⇒ OVERDUE ก่อน (§1.5) · WARN_ONLY + ค้าง ⇒ ok warnings [OVERDUE] · ค้าง + เกิน ⇒ warnings [OVERDUE, CREDIT_LIMIT_EXCEEDED] warning OVERDUE (มติ §10 ข้อ 6 · ชื่อตาม §11)", () => {
    decideEq("CREDIT", BigInt(0), 718_150, 15_000_000, "BLOCK_NEW", true, "ค้าง");
    decideEq("CREDIT", BigInt(14_500_000), 718_150, 15_000_000, "BLOCK_NEW", true, "ค้าง+เกิน");
    decideEq("CREDIT", BigInt(0), 718_150, 15_000_000, "WARN_ONLY", true, "WARN ค้าง");
    eq(decideEq("CREDIT", BigInt(14_500_000), 718_150, 15_000_000, "WARN_ONLY", true, "WARN ค้าง+เกิน").warnings, ["OVERDUE", "CREDIT_LIMIT_EXCEEDED"], "ลำดับคำเตือน");
  });
  await st("C-3", "[pure] creditDecision WALLET (OQ108): b −1,000,000 ⇒ ok after −281,850 creditLeft 281,850 · after 0 ⇒ ok · after +1 ⇒ WALLET_INSUFFICIENT limitSatang 0 (มติ §10 ข้อ 7) ทั้ง BLOCK_NEW/WARN_ONLY · วงเงิน L ไม่ช่วย", () => {
    for (const act of ["BLOCK_NEW", "WARN_ONLY"]) {
      decideEq("WALLET", -BigInt(1_000_000), 718_150, 0, act, false, `${act} พอ`);
      eq(decideEq("WALLET", -BigInt(718_150), 718_150, 0, act, false, `${act} พอดี`).creditLeftSatang, BigInt(0), "พอดี");
      decideEq("WALLET", -BigInt(718_149), 718_150, 15_000_000, act, false, `${act} ขาด 1 (มีวงเงินก็ไม่ช่วย)`);
      decideEq("WALLET", -BigInt(281_850), 718_150, 0, act, false, `${act} §4.4 ข ใบที่สอง`);
    }
  });
  await st("C-4", "[pure] creditDecision PAY_NOW ⇒ ok · warning null · warnings [] · afterSatang = ยอดเดิม (มติ §10 ข้อ 7) · creditLeft null ทุกกรณี (ยอดสูง · L 0 · ค้าง · BLOCK_NEW)", () => {
    for (const [b, L, od] of [[BigInt(0), 0, false], [BigInt(99_999_999_999), 0, true], [-BigInt(718_150), 15_000_000, false]] as const) for (const act of ["BLOCK_NEW", "WARN_ONLY"]) decideEq("PAY_NOW", b, 718_150, L, act, od, `PAY_NOW b${b}`);
  });
  await st("C-5", "[pure] creditDecision ใช้ bigint ทั้งหมด: afterSatang/creditLeftSatang/limitSatang เป็น bigint · ยอดเกิน 2^53 ถูกทุกหลัก", () => {
    const g = decide("CREDIT", BigInt(2) ** BigInt(60), 718_150, 15_000_000, "BLOCK_NEW");
    eq([typeof g.afterSatang, typeof g.limitSatang, g.afterSatang], ["bigint", "bigint", BigInt(2) ** BigInt(60) + BigInt(718_150)], "fail");
    const w = decide("WALLET", -(BigInt(2) ** BigInt(60)), 718_150, 0, "BLOCK_NEW"); eq([typeof w.creditLeftSatang, w.creditLeftSatang], ["bigint", BigInt(2) ** BigInt(60) - BigInt(718_150)], "wallet");
  });
  await st("C-6", "[pure] §4.4 ก ตรงตัวเลขในใบ: b 8,630,000 ⇒ 9,348,150 · เหลือ 5,651,850 · b 14,500,000 BLOCK ⇒ CREDIT_LIMIT {15,218,150 · 15,000,000} · WARN ⇒ CREDIT_LIMIT_EXCEEDED −218,150 · แข่งตามลำดับ 14,718,150 แล้ว 15,436,300 ตก · ระดับ A วงเงิน 0 ตก", () => {
    const a = decide("CREDIT", BigInt(8_630_000), 718_150, 15_000_000, "BLOCK_NEW"); eq([a.ok, a.afterSatang, a.creditLeftSatang, a.warning], [true, BigInt(9_348_150), BigInt(5_651_850), null], "ปกติ");
    const b = decide("CREDIT", BigInt(14_500_000), 718_150, 15_000_000, "BLOCK_NEW"); eq([b.ok, b.reason, b.afterSatang, b.limitSatang], [false, "CREDIT_LIMIT", BigInt(15_218_150), BigInt(15_000_000)], "เกิน BLOCK");
    const c = decide("CREDIT", BigInt(14_500_000), 718_150, 15_000_000, "WARN_ONLY"); eq([c.ok, c.warning, c.creditLeftSatang], [true, "CREDIT_LIMIT_EXCEEDED", -BigInt(218_150)], "เกิน WARN");
    const d1 = decide("CREDIT", BigInt(14_000_000), 718_150, 15_000_000, "BLOCK_NEW"); const d2 = decide("CREDIT", BigInt(String(d1.afterSatang)), 718_150, 15_000_000, "BLOCK_NEW");
    eq([d1.ok, d1.afterSatang, d2.ok, d2.afterSatang], [true, BigInt(14_718_150), false, BigInt(15_436_300)], "แข่ง");
    eq(decide("CREDIT", BigInt(0), 718_150, 0, "BLOCK_NEW").reason, "CREDIT_LIMIT", "ระดับ A L 0");
  });
  await st("C-7", "[pure] initialAgencyBookingStatus (มติ §10 ข้อ 1): CREDIT/WALLET ⇒ {ok:true, status:CONFIRMED} · PAY_NOW ⇒ {ok:true, status:HOLD} · PAY_LATER/อื่น/ไม่ใช่สตริง ⇒ {ok:false, code:VALIDATION, reason:PAY_METHOD}", () => {
    const f = P("initialAgencyBookingStatus"); const bad = { ok: false, code: "VALIDATION", reason: "PAY_METHOD" };
    eq(["CREDIT", "WALLET", "PAY_NOW", "PAY_LATER", "CASH", null].map((m) => callP(f, m).value), [{ ok: true, status: "CONFIRMED" }, { ok: true, status: "CONFIRMED" }, { ok: true, status: "HOLD" }, bad, bad, bad], "ผล");
  });
  type Money = { payable: number; P: number; C: number; Vc: number; W: number; grossUp: boolean };
  const money = (x: Money, b: string) => ({ bookingId: b, payableSatang: x.payable, passThroughSatang: x.P, commissionSatang: x.C, commissionVatSatang: x.Vc, whtSatang: x.W, whtGrossUp: x.grossUp });
  /** ชุด CHARGE เต็มรูป (ของข้อสอบ): ทุกแถว bookingKind TRIP + bookingId + unitId · commissionId เฉพาะแถวคอมฯ/VAT/WHT */
  const oChargeFull = (x: Money, b: string, c: string, u: string) => oCharge(x, b, c).map((r) => ({ ...r, bookingKind: "TRIP", bookingId: b, unitId: u, commissionId: ["CHARGE", "CHARGE_PASS_THROUGH"].includes(r.kind) ? null : c }));
  await st("C-8", "[pure] chargeEntriesOf §4.4 ก (รูปตามมติ §10 ข้อ 1): 4 แถว (+700,000 charge: · +120,000 pt: · −105,000 net: · +3,150 wht:) Σ 718,150 · ทุกแถว bookingKind TRIP + bookingId + unitId · commissionId เฉพาะแถวคอมฯ · ยอด 0 ไม่มีแถว (P 0 · W 0 · ไม่ gross-up · payable = P) · Vc > 0 ⇒ cvat: ลบ — เทียบทั้ง object", () => {
    const f = P("chargeEntriesOf"); const b = "bk1", c = "cm1";
    const run = (x: Money) => { const r = callP(f, { ...money(x, b), unitId: uA, commissionId: c }); ok(r.ok === "RET", `throw: ${fmt(r)}`); return r.value; };
    eq(run(CASE), oChargeFull(CASE, b, c, uA), "§4.4 ก");
    for (const x of [{ ...CASE, P: 0 }, { ...CASE, W: 0 }, { ...CASE, grossUp: false }, { ...CASE, payable: 120_000, C: 0, W: 0 }, { ...CASE, Vc: 7_350 }]) eq(run(x), oChargeFull(x, b, c, uA), `ตัวแปร ${fmt(x)}`);
  });
  await st("C-9", "[pure] cancellationOf §4.4 ง (รูปตามมติ §10 ข้อ 1 · ผล {amountSatang, clawbackSatang, commissionStatus, entry}): 50% A23 จริง −368,150 clawback 105,000 VOID · เท็จ −419,075 clawback 52,500 PENDING · 100% −718,150 · 0% −18,150 · payable = P ⇒ คอมฯ 0 · ยอด 0 ⇒ entry null · n 2 ⇒ คีย์ cxl:<b>:2", () => {
    const f = P("cancellationOf");
    const exp = (x: Money, Gr: number, Pr: number, a23: boolean, n = 1) => { const e = oCancel(x, Gr, Pr, a23); return { amountSatang: e.amount, clawbackSatang: e.clawback, commissionStatus: e.status, entry: e.amount === 0 ? null : { kind: "CANCELLATION", amountSatang: e.amount, idempotencyKey: `cxl:bk1:${n}`, bookingKind: "TRIP", bookingId: "bk1" } }; };
    const got = (x: Money, Gr: number, Pr: number, a23: boolean, n?: number) => { const r = callP(f, { ...money(x, "bk1"), refundNonPtSatang: Gr, refundPassThroughSatang: Pr, clawbackOnCancel: a23, ...(n ? { n } : {}) }); ok(r.ok === "RET", `throw: ${fmt(r)}`); return r.value; };
    // ORACLE-EDIT A1.6 R4 (มติผู้คุม A1.6 รอบ 1–3): ผลมีช่องใหม่ clawbackWhtSatang = A23 ? whtSatang : mulDivHalfUp(whtSatang, Gr, payable − P) (ไม่ขึ้นกับ gross-up) — ตรวจช่องเดิมทุกค่าเท่าเดิมก่อน แล้วจึงตรวจช่องใหม่ (คิดมือ: 50% เท็จ 1,575 · 50%/100%/0% จริง 3,150 · 100% เท็จ 3,150 · 0% เท็จ 0)
    const cw = (x: Money, Gr: number, a23: boolean) => (a23 ? x.W : x.payable - x.P === 0 ? 0 : hu(x.W, Gr, x.payable - x.P));
    const chk = (x: Money, Gr: number, Pr: number, a23: boolean, what: string) => { const g = R(got(x, Gr, Pr, a23)); const { clawbackWhtSatang, ...rest } = g; eq(rest, exp(x, Gr, Pr, a23), `${what} (ช่องเดิม)`); eq(clawbackWhtSatang, cw(x, Gr, a23), `${what} clawbackWhtSatang`); };
    for (const [Gr, Pr, a23] of [[350_000, 120_000, true], [350_000, 120_000, false], [700_000, 120_000, true], [700_000, 120_000, false], [0, 120_000, true], [0, 120_000, false]] as const) chk(CASE, Gr, Pr, a23, `Gr ${Gr} A23 ${a23}`);
    eq([350_000, 700_000, 0].flatMap((Gr) => [true, false].map((a) => cw(CASE, Gr, a))), [3_150, 1_575, 3_150, 3_150, 3_150, 0], "clawbackWht คิดมือ");
    const pp = { ...CASE, payable: 120_000, C: 0, W: 0 }; chk(pp, 0, 120_000, true, "payable = P");
    chk(CASE, 0, 0, false, "ยอด 0 ⇒ entry null"); eq(R(R(got(CASE, 350_000, 120_000, true, 2)).entry).idempotencyKey, "cxl:bk1:2", "n 2");
  });
  const item = (paxTypeId: string, qty: number, amount: number, vat = 0): Item => ({ kind: "SEAT", paxTypeId, qty, unitPriceMinor: Math.round(amount / qty), amountMinor: amount, amountSatang: amount, vatSatang: vat });
  const split = (items: Item[], qa: number, allot: string): Rec[] => {
    const f = P("splitSeatItems"); const r = callP(f, items, qa, allot); // มติ §10 ข้อ 1: splitSeatItems(items, qtyAllot, allotmentId)
    ok(r.ok === "RET" && Array.isArray(r.value), `splitSeatItems: ${fmt(r)}`); return asArr(r.value);
  };
  const pick = (rows: Rec[]) => rows.map((x) => ({ paxTypeId: x.paxTypeId, qty: x.qty, amountSatang: x.amountSatang, amountMinor: x.amountMinor, vatSatang: x.vatSatang, unitPriceMinor: x.unitPriceMinor, allotmentId: x.allotmentId ?? null }));
  await st("C-10", "[pure] splitSeatItems §4.4 จ: hold 3 (โควตา 2) ⇒ ผู้ใหญ่ allot ทั้งแถว เด็ก null · โควตา 1 ⇒ ผู้ใหญ่ [1·350,000·allot] + [1·350,000·null] · 999,999 qty 7 k 3 ⇒ 428,571 + 571,428 · VAT 65,420 ⇒ 28,037 + 37,383 · unitPrice คงเดิม", () => {
    const ad = item("adult", 2, 700_000), ch = item("child", 1, 245_000);
    eq(pick(split([ad, ch], 2, "al1")), pick(oSplit([ad, ch], 2, "al1") as unknown as Rec[]), "โควตา 2");
    eq(pick(split([ad, ch], 1, "al1")), pick(oSplit([ad, ch], 1, "al1") as unknown as Rec[]), "โควตา 1");
    const big = { ...item("adult", 7, 999_999, 65_420), unitPriceMinor: 142_857 }; const got = pick(split([big], 3, "al2"));
    eq(got.map((x) => [x.qty, x.amountSatang, x.vatSatang, x.unitPriceMinor, x.allotmentId]), [[3, 428_571, 28_037, 142_857, "al2"], [4, 571_428, 37_383, 142_857, null]], "999,999/7");
  });
  await st("C-11", "[pure] splitSeatItems สุ่ม 500 กรณี: Σ ทุกช่องเงิน + qty เท่าเดิม · ที่นั่งที่ได้ allot = min(qa, Σ qty SEAT) · ส่วนแรกของแถวที่แบ่ง = mulDivHalfUp ของข้อสอบ · ตรงตัวแบ่งของข้อสอบทุกแถว", () => {
    let seed = 1_234_567; const rnd = (n: number) => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return seed % n; };
    for (let i = 0; i < 500; i++) {
      const n = 1 + rnd(4); const items: Item[] = [];
      for (let j = 0; j < n; j++) { const qty = 1 + rnd(9); items.push({ ...item(`p${j}`, qty, 1 + rnd(3_000_000), rnd(200_000)), unitPriceMinor: 1 + rnd(400_000) }); }
      const tot = items.reduce((a, x) => a + x.qty, 0); const qa = rnd(tot + 1);
      const got = pick(split(items, qa, "al")); const exp = pick(oSplit(items, qa, "al") as unknown as Rec[]);
      if (!isDeepStrictEqual(got, exp)) throw new AssertFail(`กรณี ${i} qa ${qa}: ได้ ${fmt(got)} ต้อง ${fmt(exp)}`);
      for (const k of ["amountSatang", "amountMinor", "vatSatang", "qty"] as const) eq(got.reduce((a, x) => a + Number(x[k]), 0), items.reduce((a, x) => a + x[k], 0), `กรณี ${i} Σ ${k}`);
      eq(got.filter((x) => x.allotmentId).reduce((a, x) => a + Number(x.qty), 0), Math.min(qa, tot), `กรณี ${i} ที่นั่ง allot`);
    }
  });
  await st("C-12", "[pure] agentLedgerEntityId(object) = \"agl1_\" + sha256(JSON([\"agency.ledger.v1\", kind, tenantId, agentAccountId, unitId ?? \"\", amountSatang, reasonCode, idempotencyKey])) (มติ §11 R-1 · คิดเองด้วย node:crypto) · คงที่ · ทุกช่องรวมคีย์เปลี่ยนผล · ADJUSTMENT ยอดมีเครื่องหมาย (มติ §10 ข้อ 13)", () => {
    const f = P("agentLedgerEntityId");
    const of = (kind: string, t: string, a: string, u: string | null, amt: number, rc: string, k: string) => { const r = callP(f, { kind, tenantId: t, agentAccountId: a, unitId: u, amountSatang: amt, reasonCode: rc, idempotencyKey: k }); ok(r.ok === "RET" && typeof r.value === "string", `ผล: ${fmt(r)}`); return String(r.value); };
    const base = ["REFUND_TO_AGENT", "t1", "a1", "u1", 281_850, "OTHER", "st:k1"] as const;
    eq(of(...base), oEntityId(...base), "สูตร"); eq(of(...base), of(...base), "คงที่");
    eq(of("ADJUSTMENT", "t1", "a1", null, -5_000, "GOODWILL", "st:k2"), oEntityId("ADJUSTMENT", "t1", "a1", null, -5_000, "GOODWILL", "st:k2"), "unitId null · ยอดลบ");
    ok(of("ADJUSTMENT", "t1", "a1", null, -5_000, "GOODWILL", "st:k2") !== of("ADJUSTMENT", "t1", "a1", null, 5_000, "GOODWILL", "st:k2"), "เครื่องหมายต้องเปลี่ยนผล");
    const vars = [of("ADJUSTMENT", "t1", "a1", "u1", 281_850, "OTHER", "st:k1"), of("REFUND_TO_AGENT", "t2", "a1", "u1", 281_850, "OTHER", "st:k1"), of("REFUND_TO_AGENT", "t1", "a2", "u1", 281_850, "OTHER", "st:k1"), of("REFUND_TO_AGENT", "t1", "a1", "u2", 281_850, "OTHER", "st:k1"),
      of("REFUND_TO_AGENT", "t1", "a1", "u1", 281_851, "OTHER", "st:k1"), of("REFUND_TO_AGENT", "t1", "a1", "u1", 281_850, "GOODWILL", "st:k1"), of("REFUND_TO_AGENT", "t1", "a1", "u1", 281_850, "OTHER", "st:k2")];
    eq(new Set([of(...base), ...vars]).size, 8, "ทุกช่องเปลี่ยนผล (รวมคีย์ · R-1)");
  });
  await st("C-13", "[pure] AGENCY_CONFIRM_ENABLED === true (ค่าคงที่ปิดทาง §1.6 · MINOR 13)", () => { ok(CORE.mod, `${NB}: ${CORE.err}`); ok("AGENCY_CONFIRM_ENABLED" in (CORE.mod ?? {}), `${NB}: ไม่ส่งออก AGENCY_CONFIRM_ENABLED`); eq(CORE.mod?.AGENCY_CONFIRM_ENABLED, true, "ค่า"); });
  await st("C-14", "[pure+code] กับดัก (ข้อเท็จจริงที่จด §1.2 · §8.5 ข้อ 6): ค่าเริ่มระดับ A = payDefault CREDIT และ A13 creditLimit = ชั้น AGENT อย่างเดียว ค่าเริ่ม 0 ⇒ ตัวตัดสินของผู้สร้างคืน BLOCK CREDIT_LIMIT ทุกยืนยันของระดับ A จนตั้งวงเงินรายราย", () => {
    const defs = read("src/lib/core/settings/defs/agency.ts");
    ok(/\bA:\s*\{[^}]*payDefault:\s*"CREDIT"/.test(defs), "ระดับ A payDefault ไม่ใช่ CREDIT แล้ว (ข้อเท็จจริงเปลี่ยน — แจ้งผู้คุม)");
    ok(/key:\s*"agency\.money\.creditLimit"[^\n]*chain:\s*A_ONLY[^\n]*d:\s*all\(0\)/.test(defs), "A13 ไม่ใช่ AGENT อย่างเดียว ค่า 0 แล้ว");
    ok(/key:\s*"agency\.money\.overLimitAction"[\s\S]{0,200}d:\s*all\("BLOCK_NEW"\)/.test(defs), "A14 ค่าเริ่มไม่ใช่ BLOCK_NEW");
    const d = decide("CREDIT", BigInt(0), 718_150, 0, "BLOCK_NEW"); eq([d.ok, d.reason], [false, "CREDIT_LIMIT"], "ค่าเริ่มระดับ A");
    INFO.push("C-14: ระดับ A (A11 = CREDIT ค่าเริ่ม) + A13 = 0 ⇒ ทุกยืนยันถูก BLOCK_NEW CREDIT_LIMIT จนร้านตั้งวงเงินรายเอเจนซี่ (จอต้องเตือน CREDIT_LIMIT_ZERO · a2)");
  });

  // ═══════════════ L ตัวเขียน ═══════════════
  section("L", "ตัวเขียนเดียว postAgentLedgerInTx (§4.2 §5.3 · ฐานจริง)");
  const outOf = (r: Rec, what: string): Rec => { ok(r.ok === true || (r.ok === undefined && "entries" in r), `${what}: ${fmt(r)}`); const v = R(r.value ?? r); ok(Array.isArray(v.entries), `${what}: ไม่มี entries ${fmt(v)}`); return v; };
  await st("L-1", "[db] เติมกระเป๋า 1,000,000 (§4.4 ข): แถว seq 1 · WALLET_TOPUP −1,000,000 · tenantId/unitId/tender/reference/receivedAt/actorId (= ผู้ใช้) · ไม่มีช่องของการจอง · หัวสมุด −1,000,000 lastSeq 1 version +1 · idempotencyKey ตามที่ได้รับ (มติ §10 ข้อ 3) · ผล {entries[{id seq kind amountSatang replayed:false}], balanceSatang: number, lastSeq}", async () => {
    const k = key("L1"); const h0 = await headOf(ACC.WAL);
    const v = outOf(await post(ACC.WAL, [moneyIn("WALLET_TOPUP", -1_000_000, k)]), "เติม");
    const e = asArr(v.entries); eq(e.length, 1, "จำนวน"); eq([e[0].seq, e[0].kind, e[0].amountSatang, e[0].replayed], [1, "WALLET_TOPUP", -1_000_000, false], "entry"); ok(typeof e[0].id === "string", "id");
    eq([v.balanceSatang, v.lastSeq], [-1_000_000, 1], "ผลหัวสมุด");
    const rows = await rowsOf(ACC.WAL); eq(rows.length, 1, "แถว");
    const r0 = rows[0]; eq([r0.id, r0.tenantId, r0.unitId, r0.tender, r0.reference, new Date(String(r0.receivedAt)).getTime(), r0.actorId, r0.bookingId, r0.bookingKind, r0.commissionId, r0.currency, r0.statementId, r0.accountDocId],
      [e[0].id, tA, uA, "TRANSFER", "TRX-2026-1104-8821", recv.getTime(), USR.s1, null, null, null, "THB", null, null], "แถว");
    eq(r0.idempotencyKey, k, "idempotencyKey เก็บตามที่ได้รับทุกตัวอักษร (มติ §10 ข้อ 3)");
    const h = await headOf(ACC.WAL); eq([h?.b, h?.lastSeq, Number(h?.version) - Number(h0?.version)], ["-1000000", 1, 1], "หัวสมุด");
  });
  await st("L-2", "[db] PAYMENT −718,150 (§4.4 ค เงินเข้าบัญชี PAY_NOW) · ADJUSTMENT ต้องมีคำอนุมัติ (ไม่ใช่ข้อนี้) · REFUND/PAYMENT สองแถวในชุดเดียว (1–4 รายการ) ได้ seq ติดกัน ⇒ ยอด Σ", async () => {
    const v = outOf(await post(ACC.PN, [moneyIn("PAYMENT", -718_150, key("L2a"))]), "PAYMENT"); eq([v.balanceSatang, v.lastSeq], [-718_150, 1], "หลังเงินเข้า");
    const v2 = outOf(await post(ACC.PN, [moneyIn("PAYMENT", -100, key("L2b")), moneyIn("WALLET_TOPUP", -200, key("L2c")), moneyIn("PAYMENT", -300, key("L2d"), uA2)]), "ชุด 3");
    eq(asArr(v2.entries).map((e) => e.seq), [2, 3, 4], "seq"); eq([v2.balanceSatang, v2.lastSeq], [-718_750, 4], "หัวสมุด");
    eq((await rowsOf(ACC.PN)).map((r) => r.unitId), [uA, uA, uA, uA2], "unitId ต่อแถว");
  });
  const noTouch = async (acc: string, f: () => Promise<Rec>, code: string, reason: string | string[] | undefined, what: string, field?: string) => {
    const n0 = await countRows(acc), h0 = await headOf(acc); const r = await f(); codeR(r, code, what, reason); if (field) eq(R(r.details).field, field, `${what}: details.field`);
    eq([await countRows(acc), await headOf(acc)], [n0, h0], `${what}: ฐานต้องไม่เปลี่ยน`);
  };
  await st("L-3", "[db] เครื่องหมายผิด ⇒ VALIDATION SIGN ไม่ถึงฐาน: WALLET_TOPUP +100 · PAYMENT +100 · REFUND_TO_AGENT −100 · บัญชีที่ยังไม่มีหัวสมุด ⇒ ไม่สร้างหัวสมุด (ตรวจก่อนแตะฐาน §4.2)", async () => {
    await noTouch(ACC.K2, () => post(ACC.K2, [moneyIn("WALLET_TOPUP", 100, key())]), "VALIDATION", "SIGN", "TOPUP +");
    await noTouch(ACC.K2, () => post(ACC.K2, [moneyIn("PAYMENT", 100, key())]), "VALIDATION", "SIGN", "PAYMENT +");
    await noTouch(ACC.K2, () => post(ACC.K2, [{ ...moneyIn("PAYMENT", -100, key()), kind: "REFUND_TO_AGENT", approvalId: "ap", reasonCode: "OTHER" }]), "VALIDATION", "SIGN", "REFUND −");
    await noTouch(ACC.NOHEAD, () => post(ACC.NOHEAD, [moneyIn("PAYMENT", 100, key())]), "VALIDATION", "SIGN", "ไม่มีหัวสมุด"); eq(await headOf(ACC.NOHEAD), null, "หัวสมุดไม่ถูกสร้าง");
  });
  await st("L-4", "[db] ยอด 0 ทุกชนิดของ facade ⇒ VALIDATION ZERO ไม่ถึงฐาน (กติกายอด 0 ไม่มีแถว §1.1)", async () => {
    for (const k of FACADE_KINDS) await noTouch(ACC.K2, () => post(ACC.K2, [{ ...moneyIn("PAYMENT", 0, key()), kind: k, approvalId: "ap", reasonCode: "OTHER", reason: "ปรับยอด" }]), "VALIDATION", "ZERO", k);
  });
  await st("L-5", "[db] ชนิดนอก facade (ชุด CHARGE · CANCELLATION · ชนิด A1.6/A1.7) ⇒ VALIDATION KIND_NOT_ALLOWED ไม่ถึงฐาน (§5.1: ชนิดของการจองเขียนได้จากใน modules/trips เท่านั้น)", async () => {
    for (const k of NON_FACADE_KINDS) await noTouch(ACC.K2, () => post(ACC.K2, [{ kind: k, amountSatang: k.startsWith("COMMISSION_N") ? -100 : 100, unitId: uA, bookingKind: "TRIP", bookingId: "bk", commissionId: "cm", refEntryId: "re", runId: "run", idempotencyKey: key() }]), "VALIDATION", "KIND_NOT_ALLOWED", k);
  });
  await st("L-6", "[db] ช่องอ้างอิงขาด ⇒ VALIDATION REFS (ไม่ปล่อย 23514 ดิบ): PAYMENT ไม่มี tender · ไม่มี receivedAt · ไม่มี unitId · REFUND ไม่มี approvalId/reasonCode · ADJUSTMENT ไม่มี reason", async () => {
    for (const miss of ["tender", "receivedAt", "unitId"]) await noTouch(ACC.K2, () => post(ACC.K2, [{ ...moneyIn("PAYMENT", -100, key()), [miss]: undefined }]), "VALIDATION", "REFS", `PAYMENT ขาด ${miss}`);
    await noTouch(ACC.K2, () => post(ACC.K2, [{ ...moneyIn("PAYMENT", 100, key()), kind: "REFUND_TO_AGENT", reasonCode: "OTHER" }]), "VALIDATION", "REFS", "REFUND ขาด approvalId");
    await noTouch(ACC.K2, () => post(ACC.K2, [{ ...moneyIn("PAYMENT", 100, key()), kind: "REFUND_TO_AGENT", approvalId: "ap" }]), "VALIDATION", "REFS", "REFUND ขาด reasonCode");
    await noTouch(ACC.K2, () => post(ACC.K2, [{ kind: "ADJUSTMENT", amountSatang: 100, approvalId: "ap", reasonCode: "OTHER", idempotencyKey: key() }]), "VALIDATION", "REFS", "ADJUSTMENT ขาด reason");
  });
  await st("L-7", "[db] ค่าผิดรูประดับตัวเขียน ⇒ VALIDATION + details.field ก่อนแตะฐาน (มติ §10 ข้อ 5): 0 / 5 รายการ ⇒ field entries · reference \"John Smith\" ⇒ REFERENCE_FORMAT field reference · reason 121 ตัว ⇒ field reason · reasonCode นอกรายการ ⇒ field reasonCode · ไม่หลุด 23514 ดิบ", async () => {
    await noTouch(ACC.K2, () => post(ACC.K2, []), "VALIDATION", undefined, "0 รายการ", "entries");
    await noTouch(ACC.K2, () => post(ACC.K2, [1, 2, 3, 4, 5].map((i) => moneyIn("PAYMENT", -i, key()))), "VALIDATION", undefined, "5 รายการ", "entries");
    await noTouch(ACC.K2, () => post(ACC.K2, [moneyIn("PAYMENT", -100, key(), uA, { reference: "John Smith" })]), "VALIDATION", "REFERENCE_FORMAT", "reference ชื่อคน", "reference");
    await noTouch(ACC.K2, () => post(ACC.K2, [{ kind: "ADJUSTMENT", amountSatang: 100, approvalId: "ap", reasonCode: "OTHER", reason: "ก".repeat(121), idempotencyKey: key() }]), "VALIDATION", undefined, "reason 121", "reason");
    await noTouch(ACC.K2, () => post(ACC.K2, [{ kind: "ADJUSTMENT", amountSatang: 100, approvalId: "ap", reasonCode: "FOO", reason: "ปรับยอด", idempotencyKey: key() }]), "VALIDATION", undefined, "reasonCode", "reasonCode");
  });
  await st("L-8", "[db] R-7 กันซ้ำ: คีย์เดิม + ทุกช่องเดิม ⇒ replayed:true · id/seq ของแถวเดิม · ไม่มี seq ใหม่ · balanceSatang/lastSeq ของผล = ค่าปัจจุบันของหัวสมุด (ตรึงด้วยรายการคั่นกลาง — ไม่ใช่ค่าหลังรายการเดิม)", async () => {
    const k = key("L8"); const e1 = moneyIn("PAYMENT", -5_000, k);
    const a = outOf(await post(ACC.IDEM, [e1]), "ครั้งแรก"); const h1 = await headOf(ACC.IDEM);
    const b = outOf(await post(ACC.IDEM, [e1]), "ซ้ำ"); eq([asArr(b.entries)[0].id, asArr(b.entries)[0].seq, asArr(b.entries)[0].replayed, b.balanceSatang, b.lastSeq], [asArr(a.entries)[0].id, asArr(a.entries)[0].seq, true, a.balanceSatang, a.lastSeq], "replay"); eq(await headOf(ACC.IDEM), h1, "หัวสมุด");
    const mid = outOf(await post(ACC.IDEM, [moneyIn("PAYMENT", -1, key())]), "คั่น");
    const c = outOf(await post(ACC.IDEM, [e1]), "ซ้ำหลังคั่น");
    eq([asArr(c.entries)[0].id, asArr(c.entries)[0].seq, asArr(c.entries)[0].replayed, c.balanceSatang, c.lastSeq], [asArr(a.entries)[0].id, 1, true, -5_001, 2], "replay หลังคั่น = id/seq เดิม · ยอด/lastSeq ปัจจุบัน");
    eq([mid.balanceSatang, mid.lastSeq], [-5_001, 2], "ผลของรายการคั่น"); eq(await countRows(ACC.IDEM), 2, "แถว");
  });
  await st("L-9", "[db] กันซ้ำ: คีย์เดิมคนละยอด · คนละเอเจนซี่ (ร้านเดียวกัน · คีย์ทั้งร้าน §1.4) · คนละหน่วย · คนละ tender ⇒ IDEMPOTENCY_CONFLICT · ชุดที่มีคีย์ใหม่ปนคีย์ชน ⇒ IDEMPOTENCY_CONFLICT ทั้งชุด (ไม่มีแถวใหม่)", async () => {
    const k = key("L9"); outOf(await post(ACC.IDEM2, [moneyIn("PAYMENT", -7_000, k)]), "ตั้งต้น");
    await noTouch(ACC.IDEM2, () => post(ACC.IDEM2, [moneyIn("PAYMENT", -7_001, k)]), "IDEMPOTENCY_CONFLICT", undefined, "คนละยอด");
    await noTouch(ACC.IDEM, () => post(ACC.IDEM, [moneyIn("PAYMENT", -7_000, k)]), "IDEMPOTENCY_CONFLICT", undefined, "คนละเอเจนซี่");
    await noTouch(ACC.IDEM2, () => post(ACC.IDEM2, [moneyIn("PAYMENT", -7_000, k, uA2)]), "IDEMPOTENCY_CONFLICT", undefined, "คนละหน่วย");
    await noTouch(ACC.IDEM2, () => post(ACC.IDEM2, [moneyIn("PAYMENT", -7_000, k, uA, { tender: "CASH" })]), "IDEMPOTENCY_CONFLICT", undefined, "คนละ tender");
    await noTouch(ACC.IDEM2, () => post(ACC.IDEM2, [moneyIn("PAYMENT", -1, key()), moneyIn("PAYMENT", -7_001, k)]), "IDEMPOTENCY_CONFLICT", undefined, "ชุดปน");
  });
  await st("L-10", "[db] M-3: หัวสมุดปลอม lastSeq − 1 (SQL ดิบ) ⇒ เขียนถัดไป STATE_CONFLICT INTEGRITY (ไม่ใช่ IDEMPOTENCY_CONFLICT) + OpsEvent ERROR · สมุดไม่เปลี่ยน · แก้หัวสมุดคืนแล้วเขียนต่อได้ seq ถัดไป", async () => {
    outOf(await post(ACC.INT, [moneyIn("PAYMENT", -10, key()), moneyIn("PAYMENT", -20, key())]), "ตั้งต้น");
    const t0 = new Date(Date.now() - 2_000);
    await q(`UPDATE "AgentBalance" SET "lastSeq" = "lastSeq" - 1 WHERE "agentAccountId" = $1`, [ACC.INT]);
    try {
      const n0 = await countRows(ACC.INT); const r = await post(ACC.INT, [moneyIn("PAYMENT", -30, key())]);
      codeR(r, "STATE_CONFLICT", "seq ชน", "INTEGRITY"); eq(await countRows(ACC.INT), n0, "แถว");
      const ops = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE level = 'ERROR' AND "createdAt" >= $1 AND (detail LIKE $2 OR message LIKE $2)`, [t0, `%${ACC.INT}%`]);
      ok((ops[0]?.n ?? 0) >= 1, "ไม่มี OpsEvent ERROR ที่อ้างบัญชี");
    } finally { await q(`UPDATE "AgentBalance" SET "lastSeq" = 2 WHERE "agentAccountId" = $1`, [ACC.INT]); }
    const v = outOf(await post(ACC.INT, [moneyIn("PAYMENT", -30, key())]), "หลังแก้"); eq(asArr(v.entries)[0].seq, 3, "seq");
  });
  await st("L-11", "[db] แยกร้าน: id บัญชีของร้าน B ผ่าน ctx ร้าน A ⇒ NOT_FOUND · ผลเท่ากับ id ที่ไม่มีทุกไบต์ · ไม่มีแถว AgentBalance ใหม่ (ไม่สร้างหัวสมุดให้ id ร้านอื่น) · สมุดร้าน B ไม่เปลี่ยน", async () => {
    const hb = await headOf(ACC.BB), nb = await countRows(ACC.BB), nBal = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentBalance"`))[0]?.n;
    const kk = key("L11"); const x = await post(ACC.BB, [moneyIn("PAYMENT", -100, kk)]); const y = await post(rid("ghost"), [moneyIn("PAYMENT", -100, kk)]);
    codeR(x, "NOT_FOUND", "บัญชีร้านอื่น"); eq(JSON.stringify(x), JSON.stringify(y), "ข้อความเท่ากับไม่มี");
    eq([await headOf(ACC.BB), await countRows(ACC.BB), (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentBalance"`))[0]?.n], [hb, nb, nBal], "ไม่เปลี่ยน");
  });
  await st("L-12", "[db] หัวสมุด tenant ไม่ตรงบัญชี (ปลอมด้วย SQL) ⇒ STATE_CONFLICT INTEGRITY ไม่เขียน · แก้คืนแล้วเขียนได้", async () => {
    await q(`UPDATE "AgentBalance" SET "tenantId" = $2 WHERE "agentAccountId" = $1`, [ACC.TMM, tB]);
    try { const n0 = await countRows(ACC.TMM); codeR(await post(ACC.TMM, [moneyIn("PAYMENT", -100, key())]), "STATE_CONFLICT", "หัวสมุดร้านอื่น", "INTEGRITY"); eq(await countRows(ACC.TMM), n0, "แถว"); }
    finally { await q(`UPDATE "AgentBalance" SET "tenantId" = $2 WHERE "agentAccountId" = $1`, [ACC.TMM, tA]); }
    outOf(await post(ACC.TMM, [moneyIn("PAYMENT", -100, key())]), "หลังแก้");
  });
  await st("L-13", "[db] bigint เกิน 2^31: PAYMENT −2,147,483,647 ×3 ⇒ หัวสมุด −6,442,450,941 ตรงทุกหลักทั้งในฐานและผล (balanceSatang: number) · ยอดต่อแถวเกิน int4 ⇒ VALIDATION", async () => {
    const M = 2_147_483_647;
    const v = outOf(await post(ACC.BIG, [1, 2, 3].map(() => moneyIn("PAYMENT", -M, key()))), "สามแถว"); eq(v.balanceSatang, -3 * M, "ผล");
    eq((await headOf(ACC.BIG))?.b, String(-3 * M), "ฐาน");
    await noTouch(ACC.BIG, () => post(ACC.BIG, [moneyIn("PAYMENT", -(M + 1), key())]), "VALIDATION", undefined, "int4 ล้น", "amountSatang");
  });
  await st("L-14", "[db] บัญชีที่ยังไม่มีหัวสมุด (L0 ON CONFLICT DO NOTHING): เขียนครั้งแรกสร้างหัวสมุด tenantId = ร้านของบัญชี · seq 1 · ยอดถูก", async () => {
    const v = outOf(await post(ACC.NOHEAD, [moneyIn("WALLET_TOPUP", -500, key())]), "ไม่มีหัวสมุด"); eq([v.balanceSatang, v.lastSeq], [-500, 1], "ผล");
    eq([(await headOf(ACC.NOHEAD))?.tenantId, (await headOf(ACC.NOHEAD))?.b], [tA, "-500"], "หัวสมุด");
  });
  await st("L-15", "[db] 200 การเขียนสุ่มตามลำดับ (PAYMENT/WALLET_TOPUP · 1–4 รายการ · หน่วยสุ่ม · คีย์ซ้ำสุ่ม ⇒ replay) ⇒ หลังทุกครั้ง L1–L3 ผ่าน · seq 1..n ไม่ขาด · ยอด = ผลรวมของข้อสอบ · replay ไม่เพิ่มแถว", async () => {
    let seed = 42; const rnd = (n: number) => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return seed % n; };
    const used: Rec[] = []; let sum = 0, n = 0;
    for (let i = 0; i < 200; i++) {
      let es: Rec[];
      if (used.length && rnd(5) === 0) { es = [used[rnd(used.length)]]; }
      else { es = []; const m = 1 + rnd(4); for (let j = 0; j < m; j++) es.push(moneyIn(rnd(2) ? "PAYMENT" : "WALLET_TOPUP", -(1 + rnd(5_000_000)), key("r"), rnd(2) ? uA : uA2)); }
      const v = outOf(await post(ACC.RND, es), `ครั้งที่ ${i}`);
      const fresh = asArr(v.entries).filter((e) => e.replayed === false);
      if (es.length === 1 && used.includes(es[0])) eq(fresh.length, 0, `ครั้งที่ ${i} replay`);
      else { for (const e of es) { sum += Number(e.amountSatang); used.push(e); } n += es.length; }
      eq([v.balanceSatang, v.lastSeq], [sum, n], `ครั้งที่ ${i} ผล`);
      const bad = await ledgerViol([tA]); if (bad.length) throw new AssertFail(`ครั้งที่ ${i}: ${fmt(bad.slice(0, 3))}`);
    }
    eq((await rowsOf(ACC.RND)).map((r) => r.seq), Array.from({ length: n }, (_, i) => i + 1), "seq 1..n");
  });
  await st("L-16", "[db] แข่ง 12 ผู้เขียนพร้อมกัน × 5 ครั้ง (tx แยก · การเชื่อมต่อแยกของ Prisma) บนบัญชีเดียว ⇒ ทุกตัวสำเร็จ · ไม่มี 40P01 · seq 1..60 · ยอด = Σ · ตัวสุ่มอ่านคู่ขนาน (pg แยก) ไม่เคยเห็น หัวสมุด ≠ Σ / seq ขาด", async () => {
    T("postAgentLedgerInTx");
    let stop = false; let samples = 0; const seen = new Set<string>();
    const sampler = (async () => { while (!stop) { try { for (const v of await ledgerViol([tA])) seen.add(v); samples++; } catch { await sleep(5); } } })();
    const res: Rec[] = []; let sum = 0;
    try {
      await withTimer(Promise.all(Array.from({ length: 12 }, async (_, w) => { for (let i = 0; i < 5; i++) { const a = -(1_000 + w * 10 + i); sum += a; res.push(await post(ACC.CONC, [moneyIn("PAYMENT", a, key(`c${w}`))])); } })), 240_000, "L-16");
    } finally { stop = true; await sampler; }
    ok(!res.some(isDeadlock), `40P01: ${fmt(res.filter(isDeadlock).slice(0, 2))}`);
    const bad = res.filter((r) => !(r.ok === true || "entries" in r)); eq(bad.slice(0, 3), [], "ผลล้ม");
    eq((await rowsOf(ACC.CONC)).map((r) => r.seq), Array.from({ length: 60 }, (_, i) => i + 1), "seq");
    eq((await headOf(ACC.CONC))?.b, String(sum), "ยอด"); eq([...seen], [], `ตัวสุ่มอ่าน (${samples} ครั้ง)`); ok(samples >= 3, `ตัวสุ่มอ่านน้อยไป ${samples}`);
  });
  await st("L-17", "[db] คีย์เดียวพร้อมกัน ×10: เนื้อเดียวกัน ⇒ 1 แถว · ทุกผลชี้ id เดียว · 9 replayed · เนื้อต่างกัน (10 ยอด) ⇒ 1 แถว · ที่เหลือ IDEMPOTENCY_CONFLICT · ไม่มี throw/40P01/23505 ดิบ", async () => {
    T("postAgentLedgerInTx");
    const k = key("L17"); const e = moneyIn("PAYMENT", -4_242, k);
    const rs = await withTimer(Promise.all(Array.from({ length: 10 }, () => post(ACC.RF3, [e]))), 120_000, "L-17a");
    ok(rs.every((r) => r.ok === true || "entries" in r), `ผล: ${fmt(rs.filter((r) => !(r.ok === true || "entries" in r)).slice(0, 2))}`);
    const ids = new Set(rs.map((r) => String(asArr(R(r.value ?? r).entries)[0]?.id))); eq(ids.size, 1, "id เดียว");
    eq(rs.filter((r) => asArr(R(r.value ?? r).entries)[0]?.replayed === true).length, 9, "replayed");
    const k2 = key("L17b"); const n0 = await countRows(ACC.RF3);
    const rs2 = await withTimer(Promise.all(Array.from({ length: 10 }, (_, i) => post(ACC.RF3, [moneyIn("PAYMENT", -(100 + i), k2)]))), 120_000, "L-17b");
    eq(rs2.filter((r) => r.ok === true || "entries" in r).length, 1, "สำเร็จ 1"); ok(rs2.filter((r) => !(r.ok === true || "entries" in r)).every((r) => r.ok === false && r.code === "IDEMPOTENCY_CONFLICT"), `ที่เหลือ: ${fmt(rs2.filter((r) => r.ok !== true && r.code !== "IDEMPOTENCY_CONFLICT" && !("entries" in r)).slice(0, 2))}`);
    eq(await countRows(ACC.RF3), n0 + 1, "แถว");
  });

  // ═══════════════ A คำอนุมัติ ═══════════════
  section("A", "คำอนุมัติคืนยอด/ปรับยอด (§1.10 · §11 R-1 · §12 U-1 สองขั้น: verifyAgentLedgerApproval ก่อน tx → ใบพิสูจน์ในรายการ)");
  type Ap = { id: string; k: string; r: Rec };
  const reqAp = async (acc: string, kind: string, amount: number, o: { unit?: string | null; rc?: string; user?: string; key?: string } = {}): Promise<Ap> => {
    const k = o.key ?? key("ap");
    const r = await call(T("requestAgentLedgerApproval"), C({ user: o.user ?? "s1" }), { agentAccountId: acc, kind, unitId: o.unit === undefined ? uA : o.unit, amountSatang: amount, reasonCode: o.rc ?? "OTHER", idempotencyKey: k });
    return { id: String(R(r.value).requestId ?? ""), k, r };
  };
  const apOk = async (acc: string, kind: string, amount: number, o: { unit?: string | null; rc?: string; user?: string; key?: string } = {}): Promise<Ap> => { const x = await reqAp(acc, kind, amount, o); ok(x.r.ok === true && x.id, `ขอคำอนุมัติ: ${fmt(x.r)}`); return x; };
  const decideAp = async (requestId: string, by: string, status: "APPROVED" | "REJECTED") => {
    const t = String((await q<{ t: string }>(`SELECT "tenantId" AS t FROM "ApprovalRequest" WHERE id = $1`, [requestId]))[0]?.t);
    await q(`UPDATE "ApprovalRequest" SET status = $2::"ApprovalStatus", "decidedAt" = now() WHERE id = $1`, [requestId, status]);
    await insertRow("ApprovalDecision", { id: rid("ad"), tenantId: t, requestId, stepOrder: 1, decidedById: by, decision: status });
  };
  const refundEntry = (amount: number, ap: { id: string; k: string }, o: Rec = {}): Rec => ({ ...moneyIn("PAYMENT", 0, ap.k), kind: "REFUND_TO_AGENT", amountSatang: amount, approvalId: ap.id, reasonCode: "OTHER", ...o });
  const adjEntry = (amount: number, ap: { id: string; k: string }, rc: string, unitId: string | null, o: Rec = {}): Rec => ({ kind: "ADJUSTMENT", amountSatang: amount, unitId, approvalId: ap.id, reasonCode: rc, reason: "ปรับยอดตามใบแจ้ง", idempotencyKey: ap.k, ...o });
  /** ขั้น 1 (นอก tx): verifyAgentLedgerApproval(ctx, { agentAccountId, entry }) */
  const verify = async (acc: string, e: Rec, ctx: Rec = C()) => call(T("verifyAgentLedgerApproval"), ctx, { agentAccountId: acc, entry: { kind: e.kind, amountSatang: e.amountSatang, unitId: e.unitId ?? null, approvalId: e.approvalId, reasonCode: e.reasonCode, idempotencyKey: e.idempotencyKey } });
  /** รายการ + ใบพิสูจน์ (verify สำเร็จเท่านั้น) */
  const proofed = async (acc: string, e: Rec, user = "s1"): Promise<Rec> => { const v = await verify(acc, e, C({ user })); ok(v.ok === true, `verify: ${fmt(v)}`); return { ...e, approval: v.value }; };
  /** สองขั้น: verify (ล้ม ⇒ คืนผลของ verify) → post */
  const postAp = async (acc: string, e: Rec, o: { user?: string } = {}): Promise<Rec> => { const v = await verify(acc, e, C({ user: o.user ?? "s1" })); if (v.ok !== true) return v; return post(acc, [{ ...e, approval: v.value }], o); };
  const consumedN = async (id: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE action = 'agency.approval.consumed' AND "targetId" = $1`, [id]))[0]?.n ?? -1;
  const posted = (r: Rec) => r.ok === true || "entries" in r;
  const ent0 = (r: Rec) => asArr(R(r.value ?? r).entries)[0] ?? {};
  const FX_AUDIT: string[] = [];
  const MM = "APPROVAL_MISMATCH";
  /** ตัวเขียนปฏิเสธบนบัญชีที่ยังไม่มีหัวสมุด: ผู้เรียกจับ error แล้ว commit (marker) ⇒ ไม่มีแถว · ไม่มีหัวสมุด */
  const refusedNoHead = async (acc: string, entries: Rec[], code: string, reason: string | undefined, what: string, field?: string) => {
    const m = `m${hex()}`; const x = await postCatch(acc, entries, m); const cg = R(x.caught);
    ok(x.ok === true && cg.code === code && (reason === undefined || cg.reason === reason), `${what}: ต้อง ${code} ${reason ?? ""} ได้ ${fmt(x)}`);
    if (field) eq(R(cg.details).field ?? cg.field, field, `${what}: field`);
    eq([await markerN(m), await countRows(acc), await headOf(acc)], [1, 0, null], `${what}: commit จริง · ไม่มีแถว · ไม่มีหัวสมุด`);
  };
  await st("A-1", "[service] ร้านไม่มีนโยบายอนุมัติ (ร้าน B) ⇒ FORBIDDEN APPROVAL_POLICY_REQUIRED · ไม่มี ApprovalRequest ค้าง · R-1: ไม่ส่ง idempotencyKey ⇒ VALIDATION field idempotencyKey", async () => {
    const n0 = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "ApprovalRequest" WHERE "tenantId" = $1`, [tB]))[0]?.n;
    const r = await call(T("requestAgentLedgerApproval"), { ...C({ unit: uB }), actor: { kind: "STAFF", userId: USR.ob } }, { agentAccountId: ACC.BRF, kind: "REFUND_TO_AGENT", unitId: uB, amountSatang: 1_000, reasonCode: "OTHER", idempotencyKey: key() });
    codeR(r, "FORBIDDEN", "ไม่มีนโยบาย", "APPROVAL_POLICY_REQUIRED");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "ApprovalRequest" WHERE "tenantId" = $1`, [tB]))[0]?.n, n0, "ไม่มีคำขอ");
    const nk = await call(T("requestAgentLedgerApproval"), C(), { agentAccountId: ACC.RF, kind: "REFUND_TO_AGENT", unitId: uA, amountSatang: 1_000, reasonCode: "OTHER" });
    codeR(nk, "VALIDATION", "ไม่มีคีย์"); eq(R(nk.details).field, "idempotencyKey", "field");
  });
  await st("A-2", "[service] มีนโยบาย ⇒ {requestId, entityId} · entityId = สูตร agl1_ ของข้อสอบ (รวมคีย์ · R-1) · ApprovalRequest: entityType · |ยอด| · unitId · ผู้ขอ · ADJUSTMENT ยอดมีเครื่องหมาย · verify สำเร็จ ⇒ ใบพิสูจน์ {approvalId, entityId (= สูตร), decidedById (= ผู้อนุมัติ)}", async () => {
    const ap = await apOk(ACC.RF, "REFUND_TO_AGENT", 281_850); const v = R(ap.r.value);
    eq(v.entityId, oEntityId("REFUND_TO_AGENT", tA, ACC.RF, uA, 281_850, "OTHER", ap.k), "entityId");
    eq((await q<Rec>(`SELECT "entityType", "entityId", "unitId", "amountSatang", status::text AS status, "requestedById" FROM "ApprovalRequest" WHERE id = $1`, [ap.id]))[0],
      { entityType: "agency.ledger.refund", entityId: v.entityId, unitId: uA, amountSatang: 281_850, status: "PENDING", requestedById: USR.s1 }, "แถวคำขอ");
    const ad = await apOk(ACC.ADJ, "ADJUSTMENT", -5_000, { unit: null, rc: "GOODWILL" });
    eq(R(ad.r.value).entityId, oEntityId("ADJUSTMENT", tA, ACC.ADJ, null, -5_000, "GOODWILL", ad.k), "entityId ปรับ");
    eq((await q<Rec>(`SELECT "entityType", "amountSatang", "unitId" FROM "ApprovalRequest" WHERE id = $1`, [ad.id]))[0], { entityType: "agency.ledger.adjust", amountSatang: 5_000, unitId: null }, "แถวปรับ");
    await decideAp(ap.id, USR.s2, "APPROVED"); const pv = V(await verify(ACC.RF, refundEntry(281_850, ap)), "verify");
    eq(pv, { approvalId: ap.id, entityId: oEntityId("REFUND_TO_AGENT", tA, ACC.RF, uA, 281_850, "OTHER", ap.k), decidedById: USR.s2 }, "ใบพิสูจน์");
  });
  await st("A-3", "[db] verify: PENDING / REJECTED ⇒ FORBIDDEN APPROVAL_NOT_APPROVED · APPROVED ⇒ ใบพิสูจน์ → post ⇒ REFUND +281,850 พร้อม approvalId/reasonCode · consumed 1 · ใบพิสูจน์เดิมกับรายการเดิมซ้ำ ⇒ replayed (แถวเดียว · consumed 1) · ใบพิสูจน์เดิมกับคีย์ใหม่ ⇒ ตัวเขียน APPROVAL_MISMATCH · เข็มขัด: แถว consumed ฝังก่อน ⇒ APPROVAL_USED", async () => {
    outOf(await post(ACC.RF, [moneyIn("WALLET_TOPUP", -1_000_000, key())]), "เติม");
    const p = await apOk(ACC.RF, "REFUND_TO_AGENT", 9_850);
    codeR(await verify(ACC.RF, refundEntry(9_850, p)), "FORBIDDEN", "PENDING", "APPROVAL_NOT_APPROVED");
    const rj = await apOk(ACC.RF, "REFUND_TO_AGENT", 1_000); await decideAp(rj.id, USR.s2, "REJECTED");
    codeR(await verify(ACC.RF, refundEntry(1_000, rj)), "FORBIDDEN", "REJECTED", "APPROVAL_NOT_APPROVED");
    await decideAp(p.id, USR.s2, "APPROVED"); const pe = await proofed(ACC.RF, refundEntry(9_850, p));
    const v = outOf(await post(ACC.RF, [pe]), "ใช้"); eq(asArr(v.entries)[0].amountSatang, 9_850, "ยอด");
    const last = (await rowsOf(ACC.RF)).at(-1) ?? {}; eq([last.kind, last.approvalId, last.reasonCode, last.unitId, last.idempotencyKey], ["REFUND_TO_AGENT", p.id, "OTHER", uA, p.k], "แถว");
    eq(await consumedN(p.id), 1, "consumed");
    const again = outOf(await post(ACC.RF, [pe]), "ใบพิสูจน์เดิมซ้ำ"); eq([ent0(again).replayed, ent0(again).id], [true, asArr(v.entries)[0].id], "replay"); eq([await consumedN(p.id), (await rowsOf(ACC.RF)).filter((r) => r.approvalId === p.id).length], [1, 1], "แถวเดียว");
    await noTouch(ACC.RF, () => post(ACC.RF, [{ ...pe, idempotencyKey: key() }]), "FORBIDDEN", MM, "ใบพิสูจน์เดิมกับคีย์ใหม่");
    const b = await apOk(ACC.RF, "REFUND_TO_AGENT", 2_000); await decideAp(b.id, USR.s2, "APPROVED"); const be = await proofed(ACC.RF, refundEntry(2_000, b));
    FX_AUDIT.push(await insertRow("AuditLog", { id: rid("al"), tenantId: tA, actorType: "SYSTEM", action: "agency.approval.consumed", targetType: "ApprovalRequest", targetId: b.id }));
    await noTouch(ACC.RF, () => post(ACC.RF, [be]), "FORBIDDEN", "APPROVAL_USED", "มีแถว consumed อยู่ก่อน");
  });
  await st("A-4", "[db] รายการไม่ตรงคำอนุมัติ — (ก) verify: ยอด +1 · หน่วย · reasonCode · เอเจนซี่ · ชนิด · คีย์ ⇒ APPROVAL_MISMATCH (ข) ใบพิสูจน์ที่ถูกต้องของรายการ E ใช้กับ E′ (ยอด · คีย์ · บัญชี · หน่วย) ⇒ ตัวเขียน APPROVAL_MISMATCH (ค) ใบพิสูจน์ปลอมที่คิด entityId ใหม่ให้ E′ ⇒ APPROVAL_MISMATCH (แถวคำขอไม่ตรง) · ไม่เขียน · ตัวควบคุม E ⇒ ผ่าน", async () => {
    const p = await apOk(ACC.RF2, "REFUND_TO_AGENT", 50_000); await decideAp(p.id, USR.s2, "APPROVED");
    const E = refundEntry(50_000, p);
    const vars: [string, string, Rec][] = [["ยอด", ACC.RF2, { amountSatang: 50_001 }], ["หน่วย", ACC.RF2, { unitId: uA2 }], ["reasonCode", ACC.RF2, { reasonCode: "GOODWILL" }], ["เอเจนซี่", ACC.RF3, {}], ["คีย์", ACC.RF2, { idempotencyKey: key() }]];
    for (const [w, acc, o] of vars) codeR(await verify(acc, { ...E, ...o }), "FORBIDDEN", `verify ${w}`, MM);
    codeR(await verify(ACC.RF2, adjEntry(50_000, p, "OTHER", uA)), "FORBIDDEN", "verify ชนิด", MM);
    const proof = R((await proofed(ACC.RF2, E)).approval);
    for (const [w, acc, o] of vars) {
      await noTouch(acc, () => post(acc, [{ ...E, ...o, approval: proof }]), "FORBIDDEN", MM, `ใบพิสูจน์ของ E กับ E′ (${w})`);
      const e2 = { ...E, ...o }; const forged = { ...proof, entityId: oEntityId("REFUND_TO_AGENT", tA, acc, (e2.unitId as string) ?? null, Number(e2.amountSatang), String(e2.reasonCode), String(e2.idempotencyKey)) };
      await noTouch(acc, () => post(acc, [{ ...e2, approval: forged }]), "FORBIDDEN", MM, `ใบพิสูจน์ปลอม entityId ใหม่ (${w})`);
    }
    outOf(await post(ACC.RF2, [{ ...E, approval: proof }]), "ตัวควบคุม E");
  });
  await st("A-5", "[db] ผู้อนุมัติ = ผู้บันทึก: verify โดย s1 ⇒ APPROVAL_SELF · ใบพิสูจน์ที่ verify โดย s2 (decidedById s1) แต่บันทึกโดย s1 ⇒ ตัวเขียน APPROVAL_SELF ไม่เขียน · s2 บันทึก ⇒ ผ่าน", async () => {
    const p = await apOk(ACC.RF2, "REFUND_TO_AGENT", 7_000); await decideAp(p.id, USR.s1, "APPROVED"); const E = refundEntry(7_000, p);
    codeR(await verify(ACC.RF2, E, C({ user: "s1" })), "FORBIDDEN", "verify ตัวเอง", "APPROVAL_SELF");
    const pe = await proofed(ACC.RF2, E, "s2"); eq(R(pe.approval).decidedById, USR.s1, "decidedById");
    await noTouch(ACC.RF2, () => post(ACC.RF2, [pe], { user: "s1" }), "FORBIDDEN", "APPROVAL_SELF", "ตัวเขียน ผู้บันทึก = ผู้อนุมัติ");
    outOf(await post(ACC.RF2, [pe], { user: "s2" }), "s2 บันทึก");
  });
  await st("A-6", "[db] คำอนุมัติของร้าน B (APPROVED · entityId ตรงสูตรของรายการ) — verify ในร้าน A ⇒ NOT_FOUND เท่ากับ id ที่ไม่มีทุกไบต์ · ใบพิสูจน์ปลอม (id ร้าน B / id ประดิษฐ์ · entityId ถูก) ให้ตัวเขียน ⇒ NOT_FOUND ทั้งคู่ ผลเท่ากันทุกไบต์ ไม่เขียน", async () => {
    const k = key("A6"); const ent = oEntityId("REFUND_TO_AGENT", tA, ACC.RF3, uA, 3_000, "OTHER", k);
    const foreign = await insertRow("ApprovalRequest", { id: rid("ap"), tenantId: tB, policyId: rid("pol"), entityType: "agency.ledger.refund", entityId: ent, unitId: uA, amountSatang: 3_000, status: "APPROVED", requestedById: USR.ob, decidedAt: new Date(), idempotencyKey: `qc-${hex(6)}` });
    await insertRow("ApprovalDecision", { id: rid("ad"), tenantId: tB, requestId: foreign, stepOrder: 1, decidedById: USR.ob, decision: "APPROVED" });
    const ghost = rid("apghost");
    const vx = await verify(ACC.RF3, refundEntry(3_000, { id: foreign, k })), vy = await verify(ACC.RF3, refundEntry(3_000, { id: ghost, k }));
    codeR(vx, "NOT_FOUND", "verify ร้านอื่น"); eq(JSON.stringify(vx), JSON.stringify(vy), "verify เท่ากับไม่มี");
    const fp = (id: string) => ({ ...refundEntry(3_000, { id, k }), approval: { approvalId: id, entityId: ent, decidedById: USR.s2 } });
    const n0 = await countRows(ACC.RF3); const x = await post(ACC.RF3, [fp(foreign)]), y = await post(ACC.RF3, [fp(ghost)]);
    codeR(x, "NOT_FOUND", "ตัวเขียน ร้านอื่น"); eq(JSON.stringify(x), JSON.stringify(y), "ตัวเขียน เท่ากับไม่มี"); eq(await countRows(ACC.RF3), n0, "ไม่เขียน");
  });
  await st("A-7", "[db] ADJUSTMENT สองขั้น (ตัวควบคุมบวก): −5,000 GOODWILL ไม่มีหน่วย ⇒ แถว unitId null · +2,000 คำอนุมัติใหม่ ⇒ บวกได้ · ขาด reason ⇒ VALIDATION REFS field reason", async () => {
    const p = await apOk(ACC.ADJ, "ADJUSTMENT", -5_000, { unit: null, rc: "GOODWILL" }); await decideAp(p.id, USR.s2, "APPROVED");
    const pe = await proofed(ACC.ADJ, adjEntry(-5_000, p, "GOODWILL", null, { reason: "ส่วนลดน้ำใจ" }));
    await noTouch(ACC.ADJ, () => post(ACC.ADJ, [{ ...pe, reason: undefined }]), "VALIDATION", "REFS", "ขาด reason", "reason");
    eq(outOf(await post(ACC.ADJ, [pe]), "ปรับลบ").balanceSatang, -5_000, "ยอด");
    const p2 = await apOk(ACC.ADJ, "ADJUSTMENT", 2_000, { rc: "AMOUNT_ERROR" }); await decideAp(p2.id, USR.s2, "APPROVED");
    eq(outOf(await postAp(ACC.ADJ, adjEntry(2_000, p2, "AMOUNT_ERROR", uA)), "ปรับบวก").balanceSatang, -3_000, "ยอด");
    eq((await rowsOf(ACC.ADJ)).map((r) => [r.kind, r.unitId, r.reasonCode]), [["ADJUSTMENT", null, "GOODWILL"], ["ADJUSTMENT", uA, "AMOUNT_ERROR"]], "แถว");
  });
  await st("A-8", "[db] ใบพิสูจน์เดียว + รายการเดียว ส่งพร้อมกัน ×6 ⇒ ใหม่ 1 · replayed 5 (id เดียว) · แถวของคำอนุมัตินี้ 1 · consumed 1 · ไม่มี 40P01/ผลล้ม", async () => {
    T("postAgentLedgerInTx");
    const p = await apOk(ACC.RF3, "REFUND_TO_AGENT", 1_111); await decideAp(p.id, USR.s2, "APPROVED"); const pe = await proofed(ACC.RF3, refundEntry(1_111, p));
    const rs = await withTimer(Promise.all(Array.from({ length: 6 }, () => post(ACC.RF3, [pe]))), 120_000, "A-8");
    ok(!rs.some(isDeadlock), "40P01"); ok(rs.every(posted), `ผลล้ม: ${fmt(rs.filter((r) => !posted(r)).slice(0, 2))}`);
    eq([rs.filter((r) => ent0(r).replayed === false).length, rs.filter((r) => ent0(r).replayed === true).length, new Set(rs.map((r) => String(ent0(r).id))).size], [1, 5, 1], "ใหม่/replay/id");
    eq([await consumedN(p.id), (await rowsOf(ACC.RF3)).filter((r) => r.approvalId === p.id).length], [1, 1], "consumed/แถว");
  });
  await st("A-9", "[db] R-1 ค่าธรรมเนียมรายเดือน: บัญชี/ยอด/เหตุเดียว คีย์ต่างกัน 2 ⇒ คำขอ 2 ใบ ใช้ได้ใบละครั้ง · คีย์เดิม ⇒ ใบเดิม · ใบที่ถูกปฏิเสธ ⇒ ขอใหม่ด้วยคีย์ใหม่ได้ใบใหม่ใช้ได้ (สองขั้นทุกครั้ง)", async () => {
    const m1 = await apOk(ACC.MON, "ADJUSTMENT", 15_000, { rc: "BANK_FEE" }), m2 = await apOk(ACC.MON, "ADJUSTMENT", 15_000, { rc: "BANK_FEE" });
    ok(m1.id !== m2.id && R(m1.r.value).entityId !== R(m2.r.value).entityId, `สองเดือนได้คำขอใบเดียวกัน: ${m1.id} ${m2.id}`);
    eq((await apOk(ACC.MON, "ADJUSTMENT", 15_000, { rc: "BANK_FEE", key: m1.k })).id, m1.id, "คีย์เดิม ⇒ ใบเดิม");
    for (const m of [m1, m2]) { await decideAp(m.id, USR.s2, "APPROVED"); outOf(await postAp(ACC.MON, adjEntry(15_000, m, "BANK_FEE", uA)), `ใช้ ${m.k}`); eq(await consumedN(m.id), 1, `consumed ${m.k}`); }
    const r1 = await apOk(ACC.MON, "ADJUSTMENT", 15_000, { rc: "BANK_FEE" }); await decideAp(r1.id, USR.s2, "REJECTED");
    codeR(await postAp(ACC.MON, adjEntry(15_000, r1, "BANK_FEE", uA)), "FORBIDDEN", "ถูกปฏิเสธ", "APPROVAL_NOT_APPROVED");
    const r2 = await apOk(ACC.MON, "ADJUSTMENT", 15_000, { rc: "BANK_FEE" }); ok(r2.id !== r1.id, "ขอใหม่ได้ใบเดิมที่ถูกปฏิเสธ");
    await decideAp(r2.id, USR.s2, "APPROVED"); outOf(await postAp(ACC.MON, adjEntry(15_000, r2, "BANK_FEE", uA)), "ใบใหม่");
    eq([(await headOf(ACC.MON))?.b, (await headOf(ACC.MON))?.lastSeq], ["45000", 3], "หัวสมุด");
  });
  await st("A-10", "[service] verifyAgentLedgerApproval เอง: ไม่มี ⇒ NOT_FOUND · PENDING ⇒ APPROVAL_NOT_APPROVED · ไม่ตรง ⇒ APPROVAL_MISMATCH · ผู้อนุมัติเอง ⇒ APPROVAL_SELF · SYSTEM ⇒ FORBIDDEN APPROVAL_STAFF_ONLY · PUBLIC/AGENT ⇒ FORBIDDEN · ตัวควบคุม: กรณีถูก ⇒ ok", async () => {
    const p = await apOk(ACC.RF2, "REFUND_TO_AGENT", 4_444); const E = refundEntry(4_444, p);
    codeR(await verify(ACC.RF2, refundEntry(4_444, { id: rid("apghost"), k: p.k })), "NOT_FOUND", "ไม่มี");
    codeR(await verify(ACC.RF2, E), "FORBIDDEN", "PENDING", "APPROVAL_NOT_APPROVED");
    await decideAp(p.id, USR.s2, "APPROVED");
    codeR(await verify(ACC.RF2, { ...E, amountSatang: 4_445 }), "FORBIDDEN", "ไม่ตรง", MM);
    codeR(await verify(ACC.RF2, E, C({ user: "s2" })), "FORBIDDEN", "ผู้อนุมัติเอง", "APPROVAL_SELF");
    codeR(await verify(ACC.RF2, E, C({ system: true })), "FORBIDDEN", "SYSTEM", "APPROVAL_STAFF_ONLY");
    codeR(await verify(ACC.RF2, E, { ...C(), channel: "WEB", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` } }), "FORBIDDEN", "PUBLIC");
    codeR(await verify(ACC.RF2, E, { ...C(), channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: ACC.RF2, agentUserId: rid("au") } }), "FORBIDDEN", "AGENT");
    V(await verify(ACC.RF2, E), "ตัวควบคุม");
  });
  await st("A-11", "[db] ใบพิสูจน์ปลอม/หมดอายุส่งตรงให้ตัวเขียน บนบัญชีที่ยังไม่มีหัวสมุด (ผู้เรียกจับ error แล้ว commit ⇒ ไม่มีแถว ไม่มีหัวสมุด): มี approvalId ไม่มีใบพิสูจน์ ⇒ VALIDATION REFS field approval · entityId ถูกแก้ ⇒ ปฏิเสธ (MISMATCH) · คำขอถูกถอนหลัง verify ⇒ APPROVAL_NOT_APPROVED · approvalId ประดิษฐ์ ⇒ NOT_FOUND · ตัวควบคุม: ใบพิสูจน์ถูกต้อง ⇒ สร้างหัวสมุดและเขียน", async () => {
    T("postAgentLedgerInTx"); const acc = ACC.NH3;
    const p = await apOk(acc, "REFUND_TO_AGENT", 8_000); await decideAp(p.id, USR.s2, "APPROVED"); const pe = await proofed(acc, refundEntry(8_000, p)); const pf = R(pe.approval);
    await refusedNoHead(acc, [{ ...pe, approval: undefined }], "VALIDATION", "REFS", "ไม่มีใบพิสูจน์", "approval");
    await refusedNoHead(acc, [{ ...pe, approval: { ...pf, entityId: `agl1_${"0".repeat(64)}` } }], "FORBIDDEN", MM, "entityId ถูกแก้");
    const ghost = rid("apghost"); await refusedNoHead(acc, [{ ...pe, approvalId: ghost, approval: { ...pf, approvalId: ghost } }], "NOT_FOUND", undefined, "id ประดิษฐ์");
    await q(`UPDATE "ApprovalRequest" SET status = 'REJECTED' WHERE id = $1`, [p.id]);
    await refusedNoHead(acc, [pe], "FORBIDDEN", "APPROVAL_NOT_APPROVED", "ถอนหลัง verify");
    await q(`UPDATE "ApprovalRequest" SET status = 'APPROVED' WHERE id = $1`, [p.id]);
    outOf(await post(acc, [pe]), "ตัวควบคุม"); eq([(await headOf(acc))?.lastSeq, await consumedN(p.id)], [1, 1], "หัวสมุด/consumed");
  });
  await st("A-12", "[db] มติ §13 (ข้อแรกของ a2): ตัวเขียนอ่านผู้ตัดสินจริง (ApprovalDecision ล่าสุด) บน tx — คำขอที่ผู้บันทึก (s1) อนุมัติเอง + ใบพิสูจน์ปลอม decidedById = s2 ⇒ FORBIDDEN APPROVAL_SELF ไม่มีแถว ไม่ใช้คำอนุมัติ · ตัวควบคุม: s2 บันทึกด้วยใบพิสูจน์เดียวกัน ⇒ ผ่าน", async () => {
    const p = await apOk(ACC.RF2, "REFUND_TO_AGENT", 3_333); await decideAp(p.id, USR.s1, "APPROVED"); const E = refundEntry(3_333, p);
    const forged = { approvalId: p.id, entityId: oEntityId("REFUND_TO_AGENT", tA, ACC.RF2, uA, 3_333, "OTHER", p.k), decidedById: USR.s2 };
    await noTouch(ACC.RF2, () => post(ACC.RF2, [{ ...E, approval: forged }], { user: "s1" }), "FORBIDDEN", "APPROVAL_SELF", "ใบพิสูจน์ปลอม decidedById");
    eq(await consumedN(p.id), 0, "ไม่ใช้คำอนุมัติ");
    outOf(await post(ACC.RF2, [{ ...E, approval: forged }], { user: "s2" }), "ตัวควบคุม s2");
  });
  await st("A-13", "[db] มติรอบตรวจซ้ำ a2: decidedById ในใบพิสูจน์เป็นข้อมูลเท่านั้น — ผู้ตัดสินจริง s2 แต่ใบพิสูจน์อ้างผู้บันทึก (s1) ⇒ บันทึกได้ (s1) · consumed 1 · ตัวควบคุมฝั่งตรงข้ามอยู่ที่ A-12", async () => {
    const p = await apOk(ACC.RF2, "REFUND_TO_AGENT", 2_222); await decideAp(p.id, USR.s2, "APPROVED"); const E = refundEntry(2_222, p);
    const claim = { approvalId: p.id, entityId: oEntityId("REFUND_TO_AGENT", tA, ACC.RF2, uA, 2_222, "OTHER", p.k), decidedById: USR.s1 };
    outOf(await post(ACC.RF2, [{ ...E, approval: claim }], { user: "s1" }), "ใบอ้างผู้บันทึก ผู้ตัดสินจริงคนอื่น"); eq(await consumedN(p.id), 1, "consumed");
  });

  // ═══════════════ T ตัวอ่าน ═══════════════
  section("T", "ตัวอ่าน agentLedgerFactsOf · agentLedgerPageOf · แยกร้าน (§5.3)");
  await st("T-1", "[service] agentLedgerFactsOf: {balanceSatang, lastSeq, lastEntryAt, overdue:false, pendingDocs} ตรงฐาน · pendingDocs = จำนวนแถวรับ/คืนที่ accountDocId ว่าง", async () => {
    const v = V(await call(T("agentLedgerFactsOf"), C(), { agentAccountId: ACC.PN }), "facts");
    const rows = await rowsOf(ACC.PN);
    eq([v.balanceSatang, v.lastSeq, v.overdue], [-718_750, 4, false], "ค่า"); eq(new Date(String(v.lastEntryAt)).getTime(), new Date(String(rows.at(-1)?.createdAt)).getTime(), "lastEntryAt");
    eq(v.pendingDocs, rows.filter((r) => ["PAYMENT", "WALLET_TOPUP", "REFUND_TO_AGENT"].includes(String(r.kind)) && r.accountDocId === null).length, "pendingDocs");
  });
  // ORACLE-EDIT A1.6 R6 (มติผู้คุม A1.6 รอบ 2): ค้างเกินกำหนดคำนวณจากการกระจายยอดเรียกเก็บ (alloc > 0 และ dueAt < now) — ใบ ISSUED ยอด 0 ไม่ถือว่าค้าง ⇒ ทั้งสองกรณี false · ใบที่สองต่อโซ่ด้วย prevStatementId (unique AgentStatement_prev_key ของ migration a16)
  await st("T-2", "[service] ค้างเกินกำหนด (§1.2 · A1.6 R6): ใบแจ้งยอด ISSUED ยอด 0 (ไม่มีแถวผูก) dueAt > now ⇒ overdue false · dueAt < now ⇒ ยัง false (ไม่มียอดเรียกเก็บ)", async () => {
    const mk = (due: Date, prev?: string) => insertRow("AgentStatement", { id: rid("st"), tenantId: tA, agentAccountId: ACC.RD, unitId: uA, code: `ST-${hex(3)}`, periodKey: `qc-${hex(3)}`, periodFrom: "2027-02-01", periodTo: "2027-02-15", status: "ISSUED", dueAt: due, issuedAt: new Date("2027-02-16T00:00:00Z"), ...(prev ? { prevStatementId: prev } : {}) });
    const first = await mk(new Date(NOW.getTime() + 5 * DAY)); eq(V(await call(T("agentLedgerFactsOf"), C(), { agentAccountId: ACC.RD }), "ยังไม่ถึง").overdue, false, "ยังไม่ถึงกำหนด");
    await mk(new Date(NOW.getTime() - DAY), first); eq(V(await call(T("agentLedgerFactsOf"), C(), { agentAccountId: ACC.RD }), "เกิน").overdue, false, "ใบยอด 0 ไม่ค้าง (R6)");
  });
  const PAGE_KEYS = ["id", "seq", "kind", "amountSatang", "unitId", "bookingId", "bookingCode", "commissionId", "tender", "reference", "receivedAt", "reasonCode", "createdAt", "statementId"];
  await st("T-3", "[service] agentLedgerPageOf: seq มาก→น้อย · limit · beforeSeq · nextBeforeSeq (หมดหน้า = null) · ช่องตาม §5.3 ครบ · limit 0 / 101 ⇒ VALIDATION", async () => {
    const f = T("agentLedgerPageOf");
    const p1 = V(await call(f, C(), { agentAccountId: ACC.RND, limit: 7 }), "หน้า 1"); const rows1 = asArr(p1.rows);
    const n = Number((await headOf(ACC.RND))?.lastSeq ?? 0); ok(n > 7, `ฟิกซ์เจอร์ RND ไม่พอ (${n})`);
    eq(rows1.map((r) => r.seq), Array.from({ length: 7 }, (_, i) => n - i), "หน้า 1"); eq(p1.nextBeforeSeq, n - 6, "nextBeforeSeq");
    for (const k of PAGE_KEYS) ok(k in rows1[0], `ไม่มีช่อง ${k}`);
    const p2 = V(await call(f, C(), { agentAccountId: ACC.RND, limit: 100, beforeSeq: 3 }), "ท้าย"); eq([asArr(p2.rows).map((r) => r.seq), p2.nextBeforeSeq], [[2, 1], null], "หน้าสุดท้าย");
    for (const lim of [0, 101]) { const r = await call(f, C(), { agentAccountId: ACC.RND, limit: lim }); ok(r.ok === false && r.code === "VALIDATION", `limit ${lim}: ${fmt(r)}`); }
  });
  await st("T-4", "[service] agentLedgerPageOf unitIds = [หน่วย A2] ⇒ เฉพาะแถว unitId นั้น (แถว unitId null ไม่ติด)", async () => {
    const v = V(await call(T("agentLedgerPageOf"), C(), { agentAccountId: ACC.PN, limit: 100, unitIds: [uA2] }), "กรองหน่วย");
    eq(asArr(v.rows).map((r) => [r.seq, r.unitId]), [[4, uA2]], "แถว");
  });
  await st("T-5", "[service] แยกร้าน: ตัวอ่านทั้งสองด้วย ctx ร้าน A กับบัญชีร้าน B ⇒ ผลเท่ากับ id ที่ไม่มีทุกไบต์ และไม่มียอด/แถวของร้าน B หลุด", async () => {
    for (const n of ["agentLedgerFactsOf", "agentLedgerPageOf"]) {
      const x = await call(T(n), C(), { agentAccountId: ACC.BB, limit: 10 }), y = await call(T(n), C(), { agentAccountId: rid("ghost"), limit: 10 });
      eq(JSON.stringify(x), JSON.stringify(y), n); ok(!(x.ok === true && (asArr(R(x.value).rows).length || R(x.value).lastSeq)), `${n} หลุด: ${fmt(x)}`);
    }
  });

  // ═══════════════ J งานกระทบยอด ═══════════════
  section("J", "งานกระทบยอด runAgentLedgerReconcile (§5.2 §4.1 §4.4 ฉ · ร้าน J K = ปลอมด้วย SQL)");
  const JACC: Record<string, string> = {};
  let jSetup = "";
  const jRow = (acc: string, seq: number, amt: number, tenant = tJ, o: Rec = {}) => insertRow("AgentLedgerEntry", { tenantId: tenant, agentAccountId: acc, unitId: uJ, seq, kind: "ADJUSTMENT", amountSatang: amt, approvalId: "apfx", reasonCode: "OTHER", reason: "ฟิกซ์เจอร์กระทบยอด", idempotencyKey: `fx:${hex()}`, actorId: "qc", ...o });
  const jHead = (acc: string, b: number, last: number, tenant = tJ) => insertRow("AgentBalance", { agentAccountId: acc, tenantId: tenant, balanceSatang: b, lastSeq: last, updatedAt: new Date() });
  const jAcc = async (k: string, tenant = tJ) => { const id = await mkAcc(`J${k}`, tenant, { status: "CLOSED", head: false }); JACC[k] = id; return id; };
  const jBooking = async (acc: string, net: number, agentAcc = acc) => insertRow("TripBooking", { id: rid("bk"), tenantId: tJ, unitId: uJ, code: `TR-QC-${hex(3)}`, publicTokenHash: hex(32), status: "CONFIRMED", productId: rid("p"), departureId: rid("d"), travelDate: "2027-03-20", channel: "AGENT_PORTAL",
    agentAccountId: agentAcc, collectMode: "AGENT", payMethod: "CREDIT", contactRoute: "VIA_AGENT", currency: "THB", grossSatang: 820_000, discountSatang: 0, agentDiscountSatang: 0, passThroughSatang: 120_000, vatSatang: 0, commissionSatang: 105_000, commissionVatSatang: 0, whtSatang: 3_150, netToShopSatang: net, accountingState: "NONE", policySnapshot: "{}" });
  const chargeSet = async (acc: string, b: string, amounts: [number, number, number, number], tenant = tJ) => {
    const kinds = ["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "WHT_GROSSUP"]; const c = rid("cm");
    for (let i = 0; i < 4; i++) await jRow(acc, i + 1, amounts[i], tenant, { kind: kinds[i], bookingKind: "TRIP", bookingId: b, commissionId: i >= 2 ? c : null, approvalId: null, reasonCode: null, reason: null });
    await jHead(acc, amounts.reduce((a, x) => a + x, 0), 4, tenant);
  };
  /** มติ §10 ข้อ 4: runAgentLedgerReconcile(now, opts?: { tenantIds?, deadline? }) */
  const recon = async (now: Date, tenantIds: string[], extra: Rec = {}) => call(T("runAgentLedgerReconcile"), now, { tenantIds, ...extra });
  const reconcile = async (now: Date) => recon(now, [tJ, tK]);
  const reportsOf = async (acc: string, since: Date) => q<{ m: string; d: string | null; l: string }>(`SELECT message AS m, detail AS d, level::text AS l FROM "OpsEvent" WHERE "createdAt" >= $1 AND (detail LIKE $2 OR message LIKE $2) ORDER BY "createdAt"`, [since, `%${acc}%`]);
  /** รายงานของบัญชีที่มีวันในคีย์ (detail "…@YYYY-MM-DD") — ไม่พึ่งหน้าต่างเวลา (J-5 รอบ 0 จับเวลาผิด) */
  const reportsOnDay = async (acc: string, day: Date) => q<{ m: string; l: string }>(`SELECT message AS m, level::text AS l FROM "OpsEvent" WHERE message LIKE 'agency.ledgerReconcile:%' AND message LIKE $1 AND detail LIKE $2`, [`%${acc}%`, `%@${day.toISOString().slice(0, 10)}%`]);
  const ledgerHash = async () => (await q<{ h: string }>(`SELECT md5(coalesce(string_agg(x, '|' ORDER BY x), '')) AS h FROM (SELECT e.id || ':' || e.seq || ':' || e."amountSatang" AS x FROM "AgentLedgerEntry" e WHERE e."tenantId" = ANY($1::text[]) UNION ALL SELECT b."agentAccountId" || ':' || b."balanceSatang" || ':' || b."lastSeq" || ':' || b.version FROM "AgentBalance" b WHERE b."tenantId" = ANY($1::text[])) z`, [[tJ, tK, tA]]))[0]?.h;
  const jNeed = async () => {
    T("runAgentLedgerReconcile");
    if (Object.keys(JACC).length || jSetup) { if (jSetup) throw new AssertFail(`ฟิกซ์เจอร์ J: ${jSetup}`); return; }
    try {
      // สะอาด: 205 บัญชี (ชุด ≤ 200 + หมุน) — แถว ADJUSTMENT ดิบ + หัวสมุดตรง
      const ids: string[] = [];
      await pool.query(`INSERT INTO "AgentAccount" (id, "tenantId", kind, code, status, "statusReason", "partyId", "unitIds", "legalName", "payeeType", "updatedAt")
        SELECT $2 || g, $1, 'AGENT', 'JB' || g, 'CLOSED', 'CLOSED_BY_SHOP', 'party' || g, ARRAY[]::text[], $3 || g, 'TH_JURISTIC', now() FROM generate_series(1, 205) g`, [tJ, rid("jb"), `${IDN_MARK} jb `]);
      for (const r of await q<{ id: string }>(`SELECT id FROM "AgentAccount" WHERE "tenantId" = $1 AND code LIKE 'JB%'`, [tJ])) ids.push(r.id);
      await pool.query(`INSERT INTO "AgentBalance" ("agentAccountId", "tenantId", "updatedAt") SELECT id, "tenantId", now() FROM "AgentAccount" WHERE "tenantId" = $1 AND code LIKE 'JB%'`, [tJ]);
      JACC.bulk = ids[0] ?? "";
      for (const k of ["clean", "b2", "b3", "b1", "l1", "l11a", "l4", "l4ok", "l11b", "late"]) await jAcc(k);
      await jAcc("kdrift", tK);
      await jRow(JACC.clean, 1, 100); await jRow(JACC.clean, 2, -40); await jHead(JACC.clean, 60, 2);
      await jRow(JACC.b2, 1, 100); await jHead(JACC.b2, 101, 1);
      await jRow(JACC.b3, 1, 100); await jRow(JACC.b3, 2, 5); await jHead(JACC.b3, 105, 1);
      await jRow(JACC.b1, 1, 100);
      await jRow(JACC.l1, 1, 100); await jHead(JACC.l1, 100, 1, tK);
      await jRow(JACC.l11a, 1, 100, tK); await jHead(JACC.l11a, 100, 1);
      const b4 = await jBooking(JACC.l4, 718_150); await chargeSet(JACC.l4, b4, [700_000, 120_000, -105_000, 3_149]);
      const b5 = await jBooking(JACC.l4ok, 718_150); await chargeSet(JACC.l4ok, b5, [700_000, 120_000, -105_000, 3_150]);
      const b6 = await jBooking(JACC.l11b, 718_150, rid("otheracc")); await chargeSet(JACC.l11b, b6, [700_000, 120_000, -105_000, 3_150]);
      await jRow(JACC.late, 1, 100); await jHead(JACC.late, 99, 1); // ท้ายลำดับ md5 ไม่แน่ — ต้องถูกพบใน run เดียวพร้อม 205 บัญชีสะอาด
      await jRow(JACC.kdrift, 1, 100, tK); await jHead(JACC.kdrift, 7, 1, tK);
    } catch (e) { jSetup = errMsg(e); throw new AssertFail(`ฟิกซ์เจอร์ J: ${jSetup}`); }
  };
  const jNow = new Date();
  const JV = (r: Rec) => { ok(r.ok !== "THROW" && r.ok !== false, `งาน: ${fmt(r)}`); return r; };
  let jT0 = new Date();
  await st("J-1", "[service] ผล {checked, drift, failed} · checked ≥ 215 ใน run เดียว (บัญชีสะอาด 205 > ชุด 200 + หมุน md5) · บัญชีปลอมทุกตัวถูกพบรวมถึงตัวท้าย · บัญชีสะอาด/การจองที่ยอดตรงไม่ถูกรายงาน", async () => {
    await jNeed(); jT0 = new Date(Date.now() - 1_000);
    const v = V(await reconcile(jNow), "งาน"); for (const k of ["checked", "drift", "failed"]) ok(k in v, `ไม่มี ${k}`);
    ok(Number(v.checked) >= 215, `checked ${String(v.checked)}`);
    for (const k of ["b2", "b3", "b1", "late"]) ok((await reportsOf(JACC[k], jT0)).length >= 1, `ไม่รายงาน ${k}`);
    eq([(await reportsOf(JACC.clean, jT0)).length, (await reportsOf(JACC.l4ok, jT0)).length, (await reportsOf(JACC.bulk, jT0)).length], [0, 0, 0], "สะอาดไม่ถูกรายงาน");
  });
  await st("J-2", "[service] กฎในรายงาน: B2 (หัวสมุด +1) · B3 (lastSeq −1) · B1 (ไม่มีหัวสมุด) · L1 (หัวสมุด tenant อื่น) · L11(ก) (แถว tenant อื่น) · L11(ข) (การจองของเอเจนซี่อื่น) · L4_BOOKING_SUM (ชุดรวม 718,149 ≠ 718,150) — ชื่อกฎอยู่ในข้อความ/รายละเอียด — OpsEvent ระดับ ERROR (มติ §10 ข้อ 4)", async () => {
    await jNeed();
    const has = async (k: string, rule: RegExp) => { const rs = await reportsOf(JACC[k], jT0); ok(rs.some((r) => r.l === "ERROR" && rule.test(`${r.m} ${r.d ?? ""}`)), `${k}: ไม่มี ERROR ${rule.source} ใน ${fmt(rs.slice(0, 2))}`); };
    await has("b2", /B2/); await has("b3", /B3/); await has("b1", /B1/); await has("l1", /L1(?!1)/); await has("l11a", /L11/); await has("l11b", /L11/); await has("l4", /L4_BOOKING_SUM/);
  });
  await st("J-3", "[service] ไม่ซ่อมเอง (§1.1 · §5.6): หลังงาน หัวสมุด/สมุดของทุกร้าน (J K A) ไม่เปลี่ยนแม้แต่ไบต์ (md5) · ค่าปลอมยังอยู่", async () => {
    await jNeed(); const h0 = await ledgerHash(); JV(await reconcile(jNow)); eq(await ledgerHash(), h0, "md5 สมุด+หัวสมุด");
    eq((await headOf(JACC.b2))?.b, "101", "B2 ยังปลอม");
  });
  await st("J-4", "[service] รายงานครั้งเดียวต่อ (บัญชี, วัน UTC): run ซ้ำวันเดียวกัน ⇒ ไม่มีรายงานใหม่ของบัญชีเดิม · วันถัดไป ⇒ รายงานอีกครั้ง", async () => {
    await jNeed(); const t1 = new Date(Date.now() - 500);
    void t1; JV(await reconcile(jNow)); eq((await reportsOnDay(JACC.b2, jNow)).length, 1, "วันเดียวกัน: รายงาน B2 ของบัญชีนี้มีแถวเดียวหลัง run หลายครั้ง");
    const next = new Date(jNow.getTime() + DAY); JV(await reconcile(next)); eq((await reportsOnDay(JACC.b2, next)).length, 1, "วันถัดไปต้องรายงาน 1 แถว");
  });
  await st("J-5", "[service] ร้านอื่นไม่บัง: tenantIds = [J, K] ⇒ พบทั้งบัญชีปลอมของ K และของ J · tenantIds = [K] ⇒ ไม่รายงานบัญชีของ J (กรองร้านจริง)", async () => {
    await jNeed(); ok((await reportsOf(JACC.kdrift, jT0)).length >= 1, "ไม่พบของร้าน K");
    const later = new Date(jNow.getTime() + 2 * DAY); // แก้รอบ 1: นับด้วยวันในคีย์รายงาน (เดิมหน้าต่าง 500 ms ติดรายงานของ J-4)
    JV(await recon(later, [tK]));
    eq((await reportsOnDay(JACC.b2, later)).length, 0, "J ต้องไม่ถูกตรวจ"); ok((await reportsOnDay(JACC.kdrift, later)).length >= 1, "K ต้องถูกตรวจ");
  });
  await st("J-6", "[service] §4.4 ฉ เส้นเต็ม: หัวสมุดปลอม lastSeq −1 บนบัญชีจริง (ร้าน A) ⇒ เขียนถัดไป INTEGRITY + งานรายงาน B3 · แก้คืน ⇒ ไม่รายงาน", async () => {
    await jNeed(); T("postAgentLedgerInTx");
    outOf(await post(ACC.RD, [moneyIn("PAYMENT", -10, key())]), "ตั้งต้น"); const last = Number((await headOf(ACC.RD))?.lastSeq);
    await q(`UPDATE "AgentBalance" SET "lastSeq" = "lastSeq" - 1 WHERE "agentAccountId" = $1`, [ACC.RD]);
    try {
      codeR(await post(ACC.RD, [moneyIn("PAYMENT", -10, key())]), "STATE_CONFLICT", "seq ชน", "INTEGRITY");
      const d3 = new Date(jNow.getTime() + 3 * DAY); JV(await recon(d3, [tA]));
      const rs = await reportsOnDay(ACC.RD, d3); ok(rs.some((r) => r.l === "ERROR" && /B3/.test(r.m)), `ไม่รายงาน B3: ${fmt(rs)}`);
    } finally { await q(`UPDATE "AgentBalance" SET "lastSeq" = $2 WHERE "agentAccountId" = $1`, [ACC.RD, last]); }
  });

  // ═══════════════ R มติผู้คุมรอบ 3 (§11 R-2 … R-7) ═══════════════
  section("R2", "§12 U-1: ตัวเขียนไม่เรียก facade และไม่ใช้การเชื่อมต่ออื่นใน tx · verify ก่อนเปิด tx");
  const FACADE_RE = /\b(requestBindings|lastDecisionOf|submitForApproval|resolvePolicy|checkApproval|requestStatuses|verifyAgentLedgerApproval)\s*\(|\btenantDb\s*\(|\bprisma\s*\.\s*\$?\w/;
  const fnBody = (src0: string, name: string) => { const i = src0.search(new RegExp(`(async\\s+)?function\\s+${name}\\s*[<(]`)); if (i < 0) return ""; const j = src0.indexOf("\n}\n", i); return src0.slice(i, j < 0 ? undefined : j); };
  await st("R2-1", "[code] ทั้งตัว writeLedgerInTx + postAgentLedgerInTx + shapeOf + ทุกฟังก์ชันในไฟล์ที่เรียกจากนั้น (proofCheckTx consumeApprovalTx ฯลฯ · ยกเว้น integrity = logOps ทาง INTEGRITY) ไม่เรียก facade approval / verify / tenantDb / prisma ดิบ · proofCheckTx อยู่ก่อน INSERT หัวสมุด · verifyAgentLedgerApproval ใช้ facade (อยู่นอก tx) · ตัวควบคุม regex", () => {
    eq([FACADE_RE.test("await requestBindings({ tenantId }"), FACADE_RE.test("lastDecisionOf (c, id)"), FACADE_RE.test("prisma.$queryRaw`x`"), FACADE_RE.test("t.$queryRaw`SELECT`"), FACADE_RE.test("t.auditLog.create({")], [true, true, true, false, false], "ตัวควบคุม regex");
    const sw = writerSrc(); const roots = ["writeLedgerInTx", "postAgentLedgerInTx", "shapeOf"]; const seen = new Set<string>(); const stack = [...roots]; const bad: string[] = [];
    while (stack.length) { const n = stack.pop() as string; if (seen.has(n)) continue; seen.add(n); const b = fnBody(sw, n); ok(b || !roots.includes(n), `${NB}: ไม่มี ${n}`); if (!b || n === "integrity") continue;
      const own = b.replace(/^[^{]*\{/, ""); if (FACADE_RE.test(own)) bad.push(`${n}: ${(FACADE_RE.exec(own) ?? [""])[0]}`);
      for (const m of own.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)) if (!seen.has(m[1]) && fnBody(sw, m[1])) stack.push(m[1]); }
    eq(bad, [], "ตัวเขียนใช้การเชื่อมต่อที่สอง"); ok(seen.has("proofCheckTx") && seen.has("consumeApprovalTx"), `ไม่เห็น proofCheckTx/consumeApprovalTx: ${[...seen].join(",")}`);
    const w = fnBody(sw, "writeLedgerInTx"); ok(w.search(/proofCheckTx\s*\(/) >= 0 && w.search(/proofCheckTx\s*\(/) < w.indexOf('INSERT INTO "AgentBalance"'), "proofCheckTx ต้องอยู่ก่อน INSERT หัวสมุด");
    ok(/requestBindings\s*\(/.test(fnBody(sw, "verifyAgentLedgerApproval")) && tf("verifyAgentLedgerApproval"), "verifyAgentLedgerApproval ไม่ได้ส่งออก/ไม่อ่าน facade");
  });
  const needApp = () => ok(!APP_POOL_ERR && DBI.mod?.prisma === (globalThis as unknown as { prisma?: unknown }).prisma, `พูลแอปของข้อสอบใช้ไม่ได้: ${APP_POOL_ERR}`);
  await st("R2-2", "[db] บันทึกคำสั่งต่อการเชื่อมต่อของพูลแอป: verify แล้ว post คืนยอดหนึ่งครั้ง (ไม่มีงานอื่นบนพูลแอป) ⇒ ตั้งแต่คำสั่งแรกของ tx (BEGIN) ถึงคำสั่งสุดท้าย (COMMIT) ไม่มีคำสั่งบนการเชื่อมต่ออื่น · คิวรี facade ของ verify อยู่ก่อน BEGIN · ตัวควบคุม: บันทึกเห็น BEGIN / FOR UPDATE / INSERT / COMMIT ของ tx", async () => {
    needApp(); T("postAgentLedgerInTx");
    const ap = await apOk(ACC.R2, "REFUND_TO_AGENT", 4_000); await decideAp(ap.id, USR.s2, "APPROVED");
    QLOG.length = 0; QLOGGING = true; let r: Rec = {};
    try { r = await postAp(ACC.R2, refundEntry(4_000, ap)); } finally { QLOGGING = false; }
    outOf(r, "โพสต์"); const L = [...QLOG];
    const lockI = L.findIndex((x) => /"AgentBalance"/.test(x.sql) && /FOR UPDATE/.test(x.sql)); ok(lockI >= 0, `ไม่เห็น FOR UPDATE (${L.length} คำสั่ง)`);
    const C0 = L[lockI].c; const beginI = L.findIndex((x) => x.c === C0 && /^\s*BEGIN/i.test(x.sql)); const lastI = L.map((x) => x.c).lastIndexOf(C0);
    ok(beginI >= 0 && beginI < lockI && /^\s*COMMIT/i.test(L[lastI].sql) && L.some((x, i) => i > lockI && x.c === C0 && /INSERT INTO "AgentLedgerEntry"/.test(x.sql)), `ตัวควบคุม: BEGIN ${beginI} · ท้าย "${L[lastI]?.sql.slice(0, 20)}"`);
    const others = L.slice(beginI, lastI + 1).filter((x) => x.c !== C0); eq(others.map((x) => x.sql.replace(/\s+/g, " ").slice(0, 90)), [], "คำสั่งบนการเชื่อมต่ออื่นระหว่าง tx");
    // คิวรี facade ของ verify (ApprovalRequest/ApprovalDecision ผ่าน prisma นอก tx) — พูลอาจคืนการเชื่อมต่อเดิมให้ tx ⇒ ไม่กรองด้วยหมายเลขการเชื่อมต่อ · ต้องอยู่ก่อน BEGIN ทั้งหมด
    const ver = L.map((x, i) => (i < beginI && /"Approval(Request|Decision)"/.test(x.sql) ? i : -1)).filter((i) => i >= 0); ok(ver.length >= 2, `ไม่เห็นคิวรี verify ก่อน BEGIN: [${ver.join(",")}] · BEGIN ${beginI}`);
    // มติ §13 A-12: ตัวเขียนอ่านผู้ตัดสินจริงบน tx ⇒ ApprovalDecision ใน tx ต้องมีครั้งเดียว และอยู่บนการเชื่อมต่อของ tx
    const inTxAp = L.slice(beginI, lastI + 1).filter((x) => /"ApprovalDecision"/.test(x.sql)); eq([inTxAp.length, inTxAp.every((x) => x.c === C0)], [1, true], "ApprovalDecision ใน tx (A-12: ครั้งเดียวบนการเชื่อมต่อของ tx)");
    INFO.push(`R2-2: ${L.length} คำสั่ง · การเชื่อมต่อ ${new Set(L.map((x) => x.c)).size} · tx = คำสั่ง ${beginI}–${lastI} (${lastI - beginI + 1} คำสั่ง บนการเชื่อมต่อเดียว) · คิวรี verify ${ver.length} ตัวก่อน BEGIN`);
  });
  await st("R2-3", "[db] พูลแอปเหลือการเชื่อมต่อว่างได้ 1 เดียว · ตัวควบคุม: โพสต์ไม่มีคำอนุมัติเสร็จ · verify (ก่อน tx) + โพสต์คืนยอดด้วยใบพิสูจน์ต้องเสร็จ (tx 15 วิ · จับเวลา 45 วิ) — หลักฐานว่า U-1 ปิดพูลค้างแล้ว", async () => {
    needApp(); T("postAgentLedgerInTx");
    const ap = await apOk(ACC.R2, "REFUND_TO_AGENT", 5_000); await decideAp(ap.id, USR.s2, "APPROVED");
    const txo = { timeout: 15_000, maxWait: 10_000 };
    const ctl = await withAppPoolFree(1, () => withTimer(postCtx(ACC.R2, C(), [moneyIn("PAYMENT", -1, key())], txo), 45_000, "ตัวควบคุม"));
    ok(posted(ctl), `ตัวควบคุม (ไม่มีคำอนุมัติ) ไม่เสร็จ — วิธีวัดใช้ไม่ได้: ${fmt(ctl)}`);
    const t0 = Date.now(); let r: Rec = {};
    try { r = await withAppPoolFree(1, () => withTimer((async () => { const e = await proofed(ACC.R2, refundEntry(5_000, ap)); return postCtx(ACC.R2, C(), [e], txo); })(), 45_000, "verify + โพสต์")); }
    catch (e) { r = { ok: "THROW", e: errMsg(e) }; }
    const ms = Date.now() - t0;
    ok(posted(r), `โพสต์ด้วยใบพิสูจน์ไม่เสร็จเมื่อพูลว่าง 1 (${ms} ms): ${fmt(r).slice(0, 200)}`); eq(await consumedN(ap.id), 1, "consumed");
    INFO.push(`R2-3: พูลว่าง 1 · verify + โพสต์ด้วยใบพิสูจน์เสร็จใน ${ms} ms`);
  });
  await st("R2-4", "[db] บัญชีที่ยังไม่มีหัวสมุด: verify สำเร็จแล้วคำขอถูกถอน (APPROVED → REJECTED) ⇒ ตัวเขียน FORBIDDEN APPROVAL_NOT_APPROVED · verify ของ id ที่ไม่มี ⇒ NOT_FOUND — ผู้เรียกจับ error แล้ว commit และยังไม่มีแถว AgentBalance · ตัวควบคุม: ใบพิสูจน์ถูกต้อง ⇒ สร้างหัวสมุดและเขียน seq 1", async () => {
    const ap = await apOk(ACC.NH2, "REFUND_TO_AGENT", 6_000); await decideAp(ap.id, USR.s2, "APPROVED"); const pe = await proofed(ACC.NH2, refundEntry(6_000, ap));
    await q(`UPDATE "ApprovalRequest" SET status = 'REJECTED' WHERE id = $1`, [ap.id]);
    await refusedNoHead(ACC.NH2, [pe], "FORBIDDEN", "APPROVAL_NOT_APPROVED", "ถอนหลัง verify");
    codeR(await verify(ACC.NH2, refundEntry(6_000, { id: rid("apghost"), k: key() })), "NOT_FOUND", "verify id ไม่มี"); eq(await headOf(ACC.NH2), null, "หัวสมุด");
    const ok2 = await apOk(ACC.NH2, "REFUND_TO_AGENT", 6_000); await decideAp(ok2.id, USR.s2, "APPROVED");
    outOf(await postAp(ACC.NH2, refundEntry(6_000, ok2)), "ตัวควบคุม"); eq([(await headOf(ACC.NH2))?.lastSeq, (await headOf(ACC.NH2))?.b], [1, "6000"], "หัวสมุด");
  });

  section("R3", "§11 R-3: ผู้กระทำ STAFF/SYSTEM เท่านั้น · รายการที่มีคำอนุมัติต้อง STAFF");
  await st("R3-1", "[db] PUBLIC / AGENT ⇒ FORBIDDEN ไม่มีแถว หัวสมุดไม่เปลี่ยน · SYSTEM ไม่มีคำอนุมัติ ⇒ ผ่าน actorId system:qc (ตัวควบคุม) · SYSTEM + รายการที่มีใบพิสูจน์ ⇒ FORBIDDEN APPROVAL_STAFF_ONLY ไม่ใช้คำอนุมัติ · STAFF ใช้ใบพิสูจน์เดิมต่อได้", async () => {
    const pub = { ...C(), channel: "WEB", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` } };
    const ag = { ...C(), channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: ACC.R3, agentUserId: rid("au") } };
    await noTouch(ACC.R3, () => postCtx(ACC.R3, pub, [moneyIn("PAYMENT", -100, key())]), "FORBIDDEN", undefined, "PUBLIC");
    await noTouch(ACC.R3, () => postCtx(ACC.R3, ag, [moneyIn("PAYMENT", -100, key())]), "FORBIDDEN", undefined, "AGENT");
    outOf(await post(ACC.R3, [moneyIn("WALLET_TOPUP", -100, key())], { system: true }), "SYSTEM"); eq((await rowsOf(ACC.R3)).at(-1)?.actorId, "system:qc", "actorId");
    const ap = await apOk(ACC.R3, "REFUND_TO_AGENT", 50); await decideAp(ap.id, USR.s2, "APPROVED"); const pe = await proofed(ACC.R3, refundEntry(50, ap));
    await noTouch(ACC.R3, () => post(ACC.R3, [pe], { system: true }), "FORBIDDEN", "APPROVAL_STAFF_ONLY", "SYSTEM + ใบพิสูจน์");
    eq(await consumedN(ap.id), 0, "คำอนุมัติไม่ถูกใช้"); outOf(await post(ACC.R3, [pe]), "STAFF ใช้ได้ต่อ");
  });

  section("R4", "§11 R-4: SAVEPOINT — ตัวเขียนล้มกลางทางแล้วผู้เรียกจับ error และ commit ⇒ หัวสมุด/คำอนุมัติไม่เพี้ยน");
  /** แถวฟิกซ์เจอร์ใน tx แยกที่ยังไม่ commit → โพสต์ (ผู้เรียกจับ error + commit) → ยืนยันว่าตัวเขียนรอล็อกของแถวนั้นจริง → commit แถวฟิกซ์เจอร์ */
  const interleave = async (row: Rec, acc: string, entries: Rec[]): Promise<{ res: Rec; marker: string }> => {
    const c1 = await pool.connect(); const marker = `m${hex()}`;
    try {
      await c1.query("BEGIN"); const xid = String((await c1.query("SELECT txid_current()::text AS x")).rows[0]?.x);
      await insertRow("AgentLedgerEntry", row, c1);
      const p = postCatch(acc, entries, marker);
      const blocked = await waitBlockedOn(xid);
      await c1.query("COMMIT");
      const res = await withTimer(p, 60_000, "โพสต์ที่ถูกแทรก");
      ok(blocked, `ฟิกซ์เจอร์ไม่ได้แทรกกลาง (ตัวเขียนไม่เคยรอล็อกของแถวฟิกซ์เจอร์) — ผล ${fmt(res)}`);
      return { res, marker };
    } catch (e) { await c1.query("ROLLBACK").catch(() => undefined); throw e; } finally { c1.release(); }
  };
  await st("R4-1", "[db] คีย์ชนแทรกกลาง (แถวคีย์เดียวกันของ tx อื่นที่ยังไม่ commit ⇒ INSERT ของตัวเขียนรอแล้ว DO NOTHING) ในคืนยอดด้วยคำอนุมัติ · ผู้เรียกจับ error แล้ว commit (marker) ⇒ IDEMPOTENCY_CONFLICT · หัวสมุด (ยอด/lastSeq/version) ไม่เปลี่ยน · ไม่มีแถว consumed · คำอนุมัติยังใช้ได้ (หลังเอาแถวชนออก ⇒ สำเร็จ consumed 1)", async () => {
    T("postAgentLedgerInTx");
    outOf(await post(ACC.R4A, [moneyIn("WALLET_TOPUP", -100_000, key())]), "ตั้งต้น"); const h0 = await headOf(ACC.R4A);
    const ap = await apOk(ACC.R4A, "REFUND_TO_AGENT", 7_000); await decideAp(ap.id, USR.s2, "APPROVED"); const pe = await proofed(ACC.R4A, refundEntry(7_000, ap)); // §12 U-1: verify ก่อน tx
    const raw = rid("e");
    try {
      const { res, marker } = await interleave({ id: raw, tenantId: tA, agentAccountId: rid("fake"), unitId: null, seq: 1, kind: "ADJUSTMENT", amountSatang: 1, approvalId: "apfx", reasonCode: "OTHER", reason: "ฟิกซ์เจอร์ชนคีย์", idempotencyKey: ap.k, actorId: "qc" }, ACC.R4A, [pe]);
      eq([res.ok, R(res.caught).code, await markerN(marker)], [true, "IDEMPOTENCY_CONFLICT", 1], `ผล ${fmt(res.caught)}`);
      eq(await headOf(ACC.R4A), h0, "หัวสมุด"); eq(await consumedN(ap.id), 0, "แถว consumed");
    } finally { await purgeIds([raw]); }
    outOf(await post(ACC.R4A, [pe]), "ใบพิสูจน์/คำอนุมัติยังใช้ได้"); eq(await consumedN(ap.id), 1, "consumed 1");
  });
  await st("R4-2", "[db] seq ชนแทรกกลาง (แถว seq = lastSeq+1 ของ tx อื่นที่ยังไม่ commit ⇒ 23505 _agentAccountId_seq_key) · ผู้เรียกจับ error แล้ว commit (marker) ⇒ STATE_CONFLICT INTEGRITY (ไม่ใช่ IDEMPOTENCY_CONFLICT) · หัวสมุดไม่เปลี่ยน · หลังเอาแถวชนออกเขียนต่อได้ seq ถัดไป", async () => {
    T("postAgentLedgerInTx");
    outOf(await post(ACC.R4B, [moneyIn("WALLET_TOPUP", -100_000, key())]), "ตั้งต้น"); const h0 = await headOf(ACC.R4B); const L0 = Number(h0?.lastSeq);
    const raw = rid("e");
    try {
      const { res, marker } = await interleave({ id: raw, tenantId: tA, agentAccountId: ACC.R4B, unitId: uA, seq: L0 + 1, kind: "PAYMENT", amountSatang: -1, tender: "CASH", receivedAt: recv, idempotencyKey: `fx:${hex()}`, actorId: "qc" }, ACC.R4B, [moneyIn("PAYMENT", -5, key())]);
      eq([res.ok, R(res.caught).code, R(res.caught).reason, await markerN(marker)], [true, "STATE_CONFLICT", "INTEGRITY", 1], `ผล ${fmt(res.caught)}`);
      eq(await headOf(ACC.R4B), h0, "หัวสมุด");
    } finally { await purgeIds([raw]); }
    eq(asArr(outOf(await post(ACC.R4B, [moneyIn("PAYMENT", -5, key())]), "เขียนต่อ").entries)[0].seq, L0 + 1, "seq");
  });

  section("R5", "§11 R-5: reference ตัด [-._/ ] ก่อนเทียบรูปเบอร์มือถือ — ตัวเขียนและ CHECK");
  const PHONES = ["081/234/5678", "081_234_5678", "081 234 5678", "081.234.5678", "081-234-5678", "0812345678", "06-1234-5678"];
  const BANKREFS = ["202612071234567890", "0012345678", "1234567890", "09123456789", "0512345678", "000123456789012345678901"];
  await st("R5-1", `[db] ตัวเขียน: ${PHONES.join(" · ")} ⇒ VALIDATION REFERENCE_FORMAT field reference ไม่แตะฐาน · เลขอ้างอิงตัวเลขล้วนรูปอื่น ${BANKREFS.join(" · ")} ⇒ บันทึกได้ reference ตามที่ส่ง`, async () => {
    for (const ph of PHONES) await noTouch(ACC.R5, () => post(ACC.R5, [moneyIn("PAYMENT", -1, key(), uA, { reference: ph })]), "VALIDATION", "REFERENCE_FORMAT", `"${ph}"`, "reference");
    for (const br of BANKREFS) { outOf(await post(ACC.R5, [moneyIn("PAYMENT", -1, key(), uA, { reference: br })]), `"${br}"`); eq((await rowsOf(ACC.R5)).at(-1)?.reference, br, `"${br}" เก็บตรง`); }
  });
  await st("R5-2", "[db] CHECK reference_check (แถวดิบ): รูปเบอร์ทั้งหมดของ R5-1 ⇒ 23514 AgentLedgerEntry_reference_check · เลขอ้างอิงตัวเลขล้วนรูปอื่น ⇒ ผ่าน", async () => {
    await needCols();
    const r = await codesC([...PHONES, ...BANKREFS].map((ref) => okRow("PAYMENT", -100, { reference: ref })));
    eq(r, [...PHONES.map(() => "23514:AgentLedgerEntry_reference_check"), ...BANKREFS.map(() => "")], "ผล");
    const intl = await codesC(["66812345678", "+66812345678", "021234567"].map((ref) => okRow("PAYMENT", -100, { reference: ref })));
    INFO.push(`R5-2: 66812345678 ⇒ ${intl[0] || "ผ่าน"} · +66812345678 ⇒ ${intl[1] || "ผ่าน"} · 021234567 (เบอร์บ้าน) ⇒ ${intl[2] || "ผ่าน"} — นอกมติ §10 ข้อ 8 (เฉพาะรูปมือถือ 0[689]) · หนี้ตัวจับ PDPA กลาง a2`);
  });

  section("R6", "§11 R-6: งานกระทบยอดหมุนรายวัน · ตรวจซ้ำล้ม ⇒ WARN และทำต่อ");
  await st("R6-1", "[service] ร้าน R 450 บัญชี (ทุกบัญชีหัวสมุดปลอม B2 ⇒ ชุดที่ตรวจต่อวัน = ชุดบัญชีในรายงาน ERROR ของวันนั้น) · ทุกรอบถูกตัดหลังหน้าแรก (สัญญาณหยุดหลังเช็กครั้งแรก = deadline ถึงหลังหนึ่งหน้า) · 6 วันติดกัน ⇒ ทุกหน้าต่าง ⌈450 ÷ ความจุต่อรอบ⌉ วันติดกันครอบครบ 450 บัญชี (คิดจากรายงานจริง) · จำนวนในรายงาน = checked", async () => {
    T("runAgentLedgerReconcile");
    const N = 450; const pre = rid("rb");
    await pool.query(`INSERT INTO "AgentAccount" (id, "tenantId", kind, code, status, "statusReason", "partyId", "unitIds", "legalName", "payeeType", "updatedAt")
      SELECT $2 || lpad(g::text, 4, '0'), $1, 'AGENT', 'RB' || g, 'CLOSED', 'CLOSED_BY_SHOP', 'party' || g, ARRAY[]::text[], $3 || g, 'TH_JURISTIC', now() FROM generate_series(1, ${N}) g`, [tR, pre, `${IDN_MARK} rb `]);
    await pool.query(`INSERT INTO "AgentLedgerEntry" (id, "tenantId", "agentAccountId", seq, kind, "amountSatang", "approvalId", "reasonCode", reason, "idempotencyKey", "actorId")
      SELECT 'e' || a.id, a."tenantId", a.id, 1, 'ADJUSTMENT', 100, 'apfx', 'OTHER', 'ฟิกซ์เจอร์หมุน', 'fx:' || a.id, 'qc' FROM "AgentAccount" a WHERE a."tenantId" = $1`, [tR]);
    await pool.query(`INSERT INTO "AgentBalance" ("agentAccountId", "tenantId", "balanceSatang", "lastSeq", "updatedAt") SELECT id, "tenantId", 101, 1, now() FROM "AgentAccount" WHERE "tenantId" = $1`, [tR]);
    const all = (await q<{ id: string }>(`SELECT id FROM "AgentAccount" WHERE "tenantId" = $1`, [tR])).map((x) => x.id); eq(all.length, N, "ฟิกซ์เจอร์");
    const base = Math.floor(Date.now() / DAY) + 400; const sets: Set<string>[] = []; const caps: number[] = [];
    for (let i = 0; i < 6; i++) {
      const now = new Date((base + i) * DAY + 12 * HOUR); let n = 0; const sig = { get aborted() { return n++ >= 1; } };
      const r = V(await recon(now, [tR], { signal: sig }), `วัน ${i}`);
      const rep = await q<{ m: string }>(`SELECT message AS m FROM "OpsEvent" WHERE "tenantId" = $1 AND level = 'ERROR' AND message LIKE 'agency.ledgerReconcile: B2 %' AND detail LIKE $2`, [tR, `%@${now.toISOString().slice(0, 10)}%`]);
      const s0 = new Set(rep.map((x) => x.m.split(" ").at(-1) ?? "")); sets.push(s0); caps.push(Number(r.checked));
      eq(s0.size, Number(r.checked), `วัน ${i}: จำนวนบัญชีในรายงาน = checked`);
    }
    const cap = Math.max(...caps); ok(cap > 0 && cap < N, `ความจุต่อรอบ ${caps.join(",")} ต้อง 0 < ความจุ < ${N} (ไม่งั้นทดสอบการหมุนไม่ได้)`);
    const w = Math.ceil(N / cap); const bad: string[] = [];
    for (let s0 = 0; s0 + w <= sets.length; s0++) { const u = new Set<string>(); for (let i = s0; i < s0 + w; i++) for (const x of sets[i]) u.add(x); const miss = all.filter((x) => !u.has(x)); if (miss.length) bad.push(`วัน ${s0}–${s0 + w - 1}: ขาด ${miss.length} (เช่น ลำดับที่ ${all.sort().indexOf(miss.sort()[0])})`); }
    INFO.push(`R6-1: checked ต่อวัน ${caps.join(",")} · ความจุต่อรอบ ${cap} · หน้าต่าง ${w} วัน`);
    eq(bad, [], `บัญชีที่ไม่ถูกตรวจภายใน ${w} วันติดกัน`);
  });
  await st("R6-2", "[service] ตรวจซ้ำล้ม: ร้าน W มีบัญชีปลอม X Y · ข้อสอบถือ FOR UPDATE หัวสมุด X (tx แยก) ⇒ การตรวจซ้ำของ X ล้ม (หมดเวลา tx ของงาน) ⇒ OpsEvent WARN ที่มี id ของ X · งานทำต่อ: Y ถูกรายงาน ERROR · failed ≥ 1 · งานจบภายใน 75 วิ", async () => {
    T("runAgentLedgerReconcile");
    const X = await mkAcc("WX", tW, { status: "CLOSED", head: false }), Y = await mkAcc("WY", tW, { status: "CLOSED", head: false });
    for (const a of [X, Y]) { await insertRow("AgentLedgerEntry", { tenantId: tW, agentAccountId: a, unitId: null, seq: 1, kind: "ADJUSTMENT", amountSatang: 100, approvalId: "apfx", reasonCode: "OTHER", reason: "ฟิกซ์เจอร์", idempotencyKey: `fx:${hex()}`, actorId: "qc" }); await insertRow("AgentBalance", { agentAccountId: a, tenantId: tW, balanceSatang: 101, lastSeq: 1, updatedAt: new Date() }); }
    const now = new Date((Math.floor(Date.now() / DAY) + 500) * DAY + 12 * HOUR); const t0 = new Date(Date.now() - 1_000);
    const c1 = await pool.connect(); let r: Rec = {}; let ms = 0;
    try {
      await c1.query("BEGIN"); await c1.query(`SELECT 1 FROM "AgentBalance" WHERE "agentAccountId" = $1 FOR UPDATE`, [X]);
      const s1 = Date.now(); r = await withTimer(recon(now, [tW]), 75_000, "งานกระทบยอดค้างเพราะล็อกของ X (ตรวจซ้ำไม่มีเวลาจำกัด)"); ms = Date.now() - s1;
    } finally { await c1.query("ROLLBACK").catch(() => undefined); c1.release(); }
    const v = V(r, "งาน"); ok(Number(v.failed) >= 1, `failed ${String(v.failed)}`);
    const warn = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE level = 'WARN' AND "createdAt" >= $1 AND (message LIKE $2 OR detail LIKE $2)`, [t0, `%${X}%`]); ok((warn[0]?.n ?? 0) >= 1, "ไม่มี WARN ที่มี id ของ X");
    ok((await reportsOnDay(Y, now)).some((x) => x.l === "ERROR"), "Y ไม่ถูกรายงาน (งานไม่ทำต่อ)");
    INFO.push(`R6-2: งานใช้ ${ms} ms ขณะ X ถูกล็อก · failed ${String(v.failed)}`);
  });

  section("R7", "§11 R-7 (ตรึงใน L-8) + พายุ/ค่าคงที่หลัง r2");
  await st("R7-1", "[db] replay ในชุดหลายรายการ: ชุด 2 รายการเขียนแล้ว · รายการอื่นคั่น 2 ครั้ง · ส่งชุดเดิมซ้ำ ⇒ replayed:true ทุกรายการ · id/seq เดิมตามลำดับ · balanceSatang/lastSeq = หัวสมุดปัจจุบัน", async () => {
    const e1 = moneyIn("PAYMENT", -100, key()), e2 = moneyIn("WALLET_TOPUP", -200, key());
    const a = outOf(await post(ACC.RD, [e1, e2]), "ชุดแรก");
    outOf(await post(ACC.RD, [moneyIn("PAYMENT", -1, key())]), "คั่น 1"); outOf(await post(ACC.RD, [moneyIn("PAYMENT", -2, key())]), "คั่น 2");
    const h = await headOf(ACC.RD); const b = outOf(await post(ACC.RD, [e1, e2]), "ซ้ำ");
    eq(asArr(b.entries).map((e) => [e.id, e.seq, e.replayed]), asArr(a.entries).map((e) => [e.id, e.seq, true]), "id/seq เดิม"); eq([String(b.balanceSatang), b.lastSeq], [h?.b, h?.lastSeq], "ยอด/lastSeq ปัจจุบัน");
  });

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย (PDPA · audit · ตารางเงินลูกค้า · ค่าคงที่)");
  const anyRan = () => cks.some((c) => c.res === "PASS" && /^(L|A)-\d+$/.test(c.id));
  await st("Z-1", "[db] PDPA ในตารางที่ลบไม่ได้: ทุกแถวสมุดของร้าน A B — reference ตรงรูปเลขอ้างอิง · reference/reason/idempotencyKey ไม่มีชื่อคน/อีเมล/ไทย/เบอร์โทร (ตัวจับมีตัวควบคุม PC-7)", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อเขียนสมุดใดผ่าน`);
    const rows = await q<Rec>(`SELECT * FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[])`, [[tA, tB]]);
    const bad = rows.filter((r) => (r.reference != null && !refOk(String(r.reference))) || piiHit(r.reference) || piiHit(r.idempotencyKey) || (r.reason != null && /[A-Za-z]{2,}\s+[A-Za-z]{2,}|@|\d{9,}/.test(String(r.reason))));
    eq(bad.map((r) => r.id), [], "แถวที่มีข้อมูลบุคคล");
  });
  await st("Z-2", "[db] audit ของ a1: แถว agency.approval.consumed (targetType ApprovalRequest · actorType USER · actorId = ผู้บันทึก) หนึ่งแถวต่อคำอนุมัติที่ใช้ · after ไม่มี reason/reference/ชื่อ/เบอร์ · ไม่มีแถว consumed ของคำอนุมัติที่ไม่ได้ใช้", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อเขียนสมุดใดผ่าน`);
    const used = (await q<{ a: string }>(`SELECT DISTINCT "approvalId" AS a FROM "AgentLedgerEntry" WHERE "tenantId" = $1 AND "approvalId" IS NOT NULL`, [tA])).map((r) => r.a).sort();
    const au = (await q<Rec>(`SELECT id, "targetType", "targetId", "actorType"::text AS "actorType", "actorId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'agency.approval.consumed'`, [tA])).filter((r) => !FX_AUDIT.includes(String(r.id))); // แถวฟิกซ์เจอร์ของ A-3 ไม่นับ
    eq(au.map((r) => String(r.targetId)).sort(), used, "หนึ่งแถวต่อคำอนุมัติที่ใช้");
    for (const r of au) { eq([r.targetType, r.actorType], ["ApprovalRequest", "USER"], "ชนิด"); ok([USR.s1, USR.s2].includes(String(r.actorId)), `actorId ${String(r.actorId)}`); const s = JSON.stringify(r.after ?? {}); ok(!/"(reason|reference|email|phone|name)"/.test(s) && !/@|[\u0E00-\u0E7F]/.test(s), `after มีข้อมูลต้องห้าม: ${s}`); }
  });
  await st("Z-3", "[db] §3 ไม่ลงเงินลูกค้า/บัญชี/คอมฯ: TripMoneyEvent TripPaymentDue TripRefundRequest AgentCommission AgentStatement(นอก T-2) TripBooking ของร้าน A B = 0 แถว · แถวสมุด accountDocId/statementId/settledAt/whtCertDocId ว่างทุกแถว (ใบนี้ไม่ตั้ง)", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อเขียนสมุดใดผ่าน`);
    const out: Record<string, number> = {};
    for (const t of ["TripMoneyEvent", "TripPaymentDue", "TripRefundRequest", "AgentCommission", "TripBooking"]) out[t] = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [[tA, tB]]))[0]?.n ?? -1;
    eq(Object.entries(out).filter(([, n]) => n !== 0), [], "แถว");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) AND ("accountDocId" IS NOT NULL OR "statementId" IS NOT NULL OR "settledAt" IS NOT NULL OR "whtCertDocId" IS NOT NULL)`, [[tA, tB]]))[0]?.n, 0, "ช่องตั้งครั้งเดียว");
  });
  await st("Z-4", "[db] L1 L2 L3 L11(ก) ทั้งร้าน A B หลังทั้งชุด · ทุกแถวสมุดของร้าน A มี tenantId = ร้านของบัญชี (L11ก) และ seq 1..n ต่อบัญชี", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อเขียนสมุดใดผ่าน`); eq(await ledgerViol([tA, tB]), [], "ค่าคงที่");
  });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); await dropControlTables(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
  await appPool.end().catch(() => undefined);
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+|X)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => c.why.includes(NB)).map((c) => c.id);
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (/^PC-/.test(c.id) || /-X$/.test(c.id) || c.id === "FATAL")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS A1.5a1 · สมุดบัญชีเอเจนซี่ (แกน) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
console.log(`ข้อชั่วคราว (รอผู้คุม): ${PROVISIONAL.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), provisional: PROVISIONAL, premig: PREMIG_OUT, groups: groupsOut })}`);
process.exit(exitCode);
