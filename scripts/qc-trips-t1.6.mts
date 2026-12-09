// QC — TRIPS T1.6a1 · ร้านยกเลิกรอบที่มีคนจอง: ยกเลิกในขั้นตอนเดียว · ปล่อยถือที่/คำขอจอง/รายการรอ · ถอนคำขอคืนเงินเปิด · คืนเงินเต็ม (ป้าย DEPARTURE_CANCEL) · ทางไม่มีเงิน · เงินเข้าหลังยกเลิก · รั้ว §6 · สิทธิ์ N3 · จอ
// oracle ของผู้เขียนข้อสอบ — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม)
// ใบสั่ง: ledger/trips-briefs/T1.6.md ร่างรอบ 2 (มติ N1–N14 · C9–C14) · ขอบเขตของไฟล์นี้ = **a1 เท่านั้น** · ข้อ MV ของ a2 อยู่ที่ scripts/qc-trips-t1.6a2.draft.txt (รวมเข้าที่นี่เมื่อ a2)
//
// กลุ่มข้อ (ทุกข้อติดระดับในชื่อ: [บริการ] [action] [หน้า] [โค้ด] [บริสุทธิ์] [งาน] [ฐาน]):
//   PC ตัวควบคุม (เขียวก่อนมีงาน)   S ไฟล์/ขอบเขต/โค้ด   P ตัวช่วยบริสุทธิ์
//   CD ยกเลิกรอบที่มีคน   GD รั้วผู้เขียนอื่น §6   RF คืนเงินเต็ม   NM ทางไม่มีเงิน/เอเจนซี่/เงินเข้าหลังยกเลิก   RC กระทบยอด   AC action   PG หน้า   PM สิทธิ์
// 🔴 ก่อนมี migration: PC + S + P รันจริง · กลุ่ม CD GD RF NM RC AC PG PM แดง "migration missing" ข้อเดียวต่อกลุ่ม (ไม่ throw) — ลำดับรันหลังมี migration: CD → GD → RF → NM → RC → AC → PG → PM (GD ต้องมาก่อนงวดของ dC ถูกปิด)
// 🔴 สัญญาที่ข้อสอบตรึง (ใบ §5 · ผู้เขียนข้อสอบเติมชื่อที่ใบไม่ได้ระบุ — แย้งได้ทาง wo-notes):
//   · cancelDepartureWithBookings(ctx: TripCtx { tenantId, actorUserId }, { unitId, departureId, expectedVersion, kind, reason, confirmBookings, idempotencyKey }, { now })
//   · resolveCancelledBooking(ctx: TripCtx, { unitId, bookingId, expectedVersion (ของการจอง), choice: REFUND|NO_MONEY|MOVE, reason?, idempotencyKey }, { now }) — a1: MOVE ⇒ { ok:false, code:"VALIDATION", details:{ reason:"MOVE_NOT_AVAILABLE_YET" } }
//   · ผลพลาด = { ok:false, code, details?: { reason } } · ข้อสอบรับรหัสที่ใบเขียนเป็น "CODE REASON" ว่า code = CODE และ details.reason = REASON · รหัสเดี่ยว (DEPARTURE_STARTED ฯลฯ) อยู่ที่ code หรือ details.reason ก็ได้ · ซ้ำคีย์ ⇒ ok:true + replayed:true (ที่ผลหรือ value)
//   · fullRefundSplitOf(receipts: { kind: "RECEIVED"|"REFUNDED", amountSatang, passThroughSatang, vatSatang }[]) ⇒ { refundSatang, refundNonPtSatang, refundPassThroughSatang, refundVatSatang } (ชื่อเดียวกับ RefundQuote · RECEIVED − REFUNDED)
//   · decideByOf(now, days, tz) ⇒ Date (หรือ ISO) · cancelOptionsOf({ options, autoRefundAfterDays }) ⇒ string[] · cancelOutcomeOf(row, now, decideBy) ⇒ { choice, overdue }
//   · ชื่อฟิลด์ฟอร์ม (§9): ยกเลิก = departureId kind reason confirmBookings expectedVersion idempotencyKey · ทางออก = bookingId expectedVersion choice reason idempotencyKey (a2 เพิ่ม targetDepartureId consentChannel consentNote)
// 🔴 แถวทดสอบอยู่ใต้ร้านชั่วคราว slug `trips-t16-*` (ผู้ใช้ `trips-t16-*@shark.local`) ลบใน finally + กวาดค้างตอนเริ่ม · ร้าน seed ไม่แตะ · ห้ามรันพร้อมข้อสอบ TRIPS อื่น
// 🔴 นาฬิกา: บริการได้ `now` ที่ฉีด (NOW = 2027-04-15T05:00Z = 12:00 เวลาร้าน) · action/หน้าใช้นาฬิกาจริง (รอบของข้อ AC/PG อยู่ปี 2027 จึงยังไม่เริ่ม)
// 🔴 ฟิกซ์เจอร์ผ่านบริการจริง quoteTrips → bookTripsNow → recordTripPayment → requestTripRefund/decideTripRefund/executeTripRefund · "แถวตรง" เฉพาะที่ระบบวันนี้สร้างไม่ได้:
//   b4/b12 เอเจนซี่เก็บเงิน (A1.4) · p1 PENDING (HOLD → PENDING + ถือ SHOP_CONFIRM) · เวลาหมดถือที่ของ h1/p1 = NOW + 1 วัน · หลักฐานซื้อเก็บแทน · รายการรอ · ทรัพยากร · RF-6 คำขอที่มีป้ายกลับ QUOTED
// ผลรันรอบ 1 (ผู้เขียนข้อสอบ · 26 พ.ย.): PC-9 แดงเพราะตัวข้อสอบ — ForbiddenError ของ action เดิมเป็นข้อความไทย "ไม่มีสิทธิ์: …" ⇒ ตัวจับรับ /forbidden|ไม่มีสิทธิ์/ แล้ว ·
//   ทางลูกค้าต้องเปิด trips.public.bookingEnabled + shopContact ของหน่วย (แบบ qc-trips-w1.3) — เพิ่มหลังรอบ 1 · ส่วนที่เหลือของ PC-9 ยังไม่ถูกรันจริง (ผู้คุมยืนยันในรอบถัดไป)
// ORACLE-EDIT T1.6 รอบ 4 (มติ F1–F6 หลังผู้ตรวจโค้ดเงิน): +S-9 CD-14 CD-15 GD-6 RF-11 RF-12 RF-13 NM-8 NM-9 NM-10 · ตรึงใหม่ NM-3 NM-7 (ยื่นใหม่หลังรับเงิน = QUOTED) RF-10 (ผู้กระทำ trips.departureCancel.autoApprove · after.status ของ requote) · รวม 82 ข้อ
// ORACLE-EDIT T1.6 รอบ 6 (มติ H1–H7): +S-10 S-11 CD-16 NM-11 PG-6 … PG-10 · รวม 91 ข้อ
// ORACLE-EDIT T1.6a2 (ผู้เขียนข้อสอบ · 2 ธ.ค. 2569 · มติรอบ a2-1 A1–A10 ท้ายใบ ชนะ §4.2 §5.2): +กลุ่ม MV 25 ข้อ (MV-1…MV-24 หลัง NM ก่อน RC · MV-25 หลัง RC) · รวม 116 ข้อ · ลบร่าง qc-trips-t1.6a2.draft.txt
//   ข้อ a1 ที่ปรับให้จริงทั้งก่อน/หลัง a2: NM-1 AC-2 (MOVE ไม่มีปลายทาง/consent ⇒ VALIDATION แทน MOVE_NOT_AVAILABLE_YET) · PG-4 (ตัดข้อย่อย "ไม่มีปุ่มย้าย") · S-11 (ตัดข้อย่อยแม่แบบ "ย้ายแล้ว") · S-3 (+ตัวช่วยเลน trips-lane-t16a2) · RC-1…3 (ปรับตาม b1/b9 ที่ย้าย)
// ORACLE-EDIT T1.6a2 รอบ 2 (มติ a2-2 C1–C7 · ข้ออ้างผู้สร้าง 2 ข้อตรวจแล้วจริง): MV-4 กุญแจเตือน 1 วันเทียบด้วย tripsMsgKey ของรอบใหม่/เดิม (id รอบตัวพิมพ์เล็ก) · MV-12 ตรวจทีละใบ + Wp3 ไม่มี X16 · MV-10 ตัวควบคุมกุญแจรูปเดิม · MV-13 VALIDATION · C2 งวด PAID คงเดิม · C3 ลำดับรหัส (MV-17 MV-18) · C5 ชื่อช่องฟอร์ม (MV-23) · C6 snapshotSha256Before/balanceDueAt ใน audit (MV-6 MV-7) · งบ C1 ในตัวช่วยเลน
// ORACLE-EDIT T1.6a2 รอบ 3 (มติ a2-3 D1–D7 · ข้ออ้าง D3 ของผู้สร้างจริง): การย้ายเริ่มต้น ณ MVNOW = NOW + 30 นาที · consent.at = now − 10 นาที · +MV-26 (D1) MV-27 (ยกเลิกปลายทางซ้ำ) MV-28 (MOVE×payTx สองลำดับ) MV-29 (D5) · D2 D3 ใน MV-14 · D4 ใน MV-16 · D7 ใน MV-12 · จับคู่งวดตามลำดับ seq (D5) · รวม 120 ข้อ
// ORACLE-EDIT T1.6a2 รอบ 4 (มติ a2-4 F1–F5 · a2-5 งบ): +MV-30 (F1 F3) MV-31 (F4) MV-32 (F5 · F2 ระดับโค้ด/เรนเดอร์) · งบในตัวช่วยเลน · รวม 123 ข้อ
// ORACLE-EDIT T1.6a2 รอบ 5 (มติ a2-6 K1–K5): MV-31 ตรึงใหม่ (K1 ช่อง consentAt มี min ไม่มี max + บริการ: at อนาคต 1 นาที ⇒ CONSENT_AT_INVALID ช่อง consent.at → ช่องฟอร์ม consentAt) · MV-8 (K2 fields balanceDueAt + ตัวแปลงช่องของจอ)
//   +MV-33 (K4 normalize ด้วยสตริงที่หลุดของนักล่า + ตัวควบคุม · ฟิกซ์เจอร์ dK4/dK4T การจอง K4p) MV-34 (K3 K5 ข้อความ + ลำดับทางเลือกข้อความ) · งบ a2-6 ในตัวช่วยเลน · รวม 125 ข้อ
//   ร้าน D ชั่วคราว (slug trips-t16-*-d) สำหรับงานงวด/เตือนของ MV-7…MV-10 · JSON_SUMMARY.notBuilt = ข้อ MV ที่แดงเพราะ a2 ยังไม่สร้าง · broken = แดงด้วยเหตุอื่น
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.6.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
// ผลที่ถูกต้องก่อนมีงาน T1.6a1: PC เขียวทั้งหมด · S-3 เขียว · ที่เหลือแดงพร้อมเหตุ ("ยังไม่มี…" / "migration missing")
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { createRequire } from "node:module";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { fromT18Lane, t18ControlOk } from "./trips-lane-t18.mjs"; // ORACLE-EDIT (T1.8a รอบ 3 · ผู้เขียนข้อสอบ): ไฟล์ของใบ T1.8 บนเลน (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในงบ §3 ของ T1.8 เท่านั้น
import { fromT16a2Lane, t16a2ControlOk, t16a2ScopeProblems, t16a2ScopeControlOk, t16a2RangeOf } from "./trips-lane-t16a2.mjs"; // ORACLE-EDIT T1.6a2 (ผู้เขียนข้อสอบ · มติ a2-1 A5 A10): ตัวช่วยเลนของ a2 — ไฟล์ในงบ [a2] ไม่นับในขอบเขต a1 (S-3) · ขอบเขต a2 ตรวจที่ MV-1
import { fromW15Lane } from "./trips-lane-w15.mjs"; /* ORACLE-EDIT W1.5a รอบ 0 (ผู้เขียนข้อสอบ · คู่ fromW14b2Lane): ไฟล์ของใบ W1.5a บนเลน l2 ในงบ §2.1 */
import { fromW14b2Lane } from "./trips-lane-w14b2.mjs"; // ORACLE-EDIT W1.4b2 รอบ 6 (ถดถอยเลน · ผู้เขียนข้อสอบ): ไฟล์ของใบ W1.4b2 บนเลน (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในงบ §2 ของ W1.4b2 เท่านั้น (ตัวควบคุมในตัวช่วย)
import { fromT19Lane } from "./trips-lane-t19.mjs"; // ORACLE-EDIT T1.9a รอบ 1 (ถดถอยเลน · ผู้เขียนข้อสอบ): ไฟล์ของใบ T1.9a บนเลน l3 (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในงบ §2 ของ T1.9 เท่านั้น (ตัวควบคุมในตัวช่วย)
import { fromT16bLane, t16bControlOk, t16bBaseOf } from "./trips-lane-t16b.mjs"; // ORACLE-EDIT T1.6b1 รอบ 1 (ผู้เขียนข้อสอบ · มติรอบ 2 ข.2): ไฟล์ของใบ T1.6b1 บนเลน (ในงบ §8.1 + มติรอบ 3–4) ไม่ใช่ของ a1 — ตัวควบคุมในตัวช่วย
import { fromA14Lane } from "./trips-lane-a14.mjs"; // ORACLE-EDIT A1.4a1 รอบ 1 (ผู้เขียนข้อสอบ · มติ §11): ไฟล์ของใบ A1.4a1 บนเลน l4 (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในตาราง/งบ §5.2 ของ A1.4 เท่านั้น (ตัวควบคุมในตัวช่วย)
import * as FX from "./trips-fixture.mjs";
import { fromMainMerge, TRIPS_MAIN_MERGE_SHA } from "./trips-main-merge.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ledger/TRIPS-PROCESS-LEAN.md §2: ข้อขอบเขต (diff/งบ/ตัวช่วยเลน) เป็นข้อมูล ไม่ใช่ด่าน

const LABEL = "qc-trips-t1.6";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
// บทเรียน T1.7a2: ตั้ง AsyncLocalStorage ก่อนโหลดโมดูลใดของ next
(globalThis as unknown as Record<string, unknown>).AsyncLocalStorage ??= (await import("node:async_hooks")).AsyncLocalStorage;

// ═══════════════ ตัวนับ SQL จริง (ก่อน import @/lib/core/db) ═══════════════
let sqlLog: string[] = [];
let counting = false;
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }], transactionOptions: { timeout: 30_000, maxWait: 10_000 } });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (counting) sqlLog.push(ev.query); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;
const realSql = () => sqlLog.filter((s) => !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(s));

// ═══════════════ harness (แบบ qc-trips-t1.7a2) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
/** ORACLE-EDIT T1.6a2: ข้อแดงเพราะ "ยังไม่สร้าง a2" (บริการตอบ MOVE_NOT_AVAILABLE_YET / ยังไม่มีสัญลักษณ์ของ a2) — แยกจากข้อสอบพัง/ฟิกซ์เจอร์ผิดใน JSON_SUMMARY.notBuilt */
class NotBuilt extends AssertFail {}
const notBuiltIds: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "SKIP" ? "SKIP: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) { if (e instanceof NotBuilt) notBuiltIds.push(id); record(id, name, "FAIL", e instanceof NotBuilt ? `ยังไม่สร้าง (a2) — ${e.message}` : e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => {
  const mine0 = cks.filter((c) => c.id.replace(/-\d+$/, "") === g);
  console.log(`  ── สรุป ${g}: ผ่าน ${mine0.filter((c) => c.res === "PASS").length}/${mine0.length}`);
};
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const num = (v: unknown): number => Number(v);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => {
  try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; }
};
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
// ORACLE-EDIT W1.4b1 (ถดถอยเลน 30 พ.ย. · ใบ ledger/trips-briefs/W1.4b.md §1 + มติ R5-1): ไฟล์ของ W1.4b1 ตามงบ (นับเทียบ merge-base กับ session/trips) ไม่นับเป็นการแตะนอกขอบเขต — ตัวอนุญาต w14bAllowed คู่กับของ T1.6 (ไม่ลบของเดิม)
const w14bGit = (a: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } }; const w14bM = "src/lib/modules/trips/"; // W1.4b
const W14B_NEW = [w14bM + "late-payment-core.ts", w14bM + "late-payment.ts", w14bM + "late-payment-actions.ts", "scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-w1.4b.draft.txt"]; // W1.4b ไฟล์ใหม่ (งบบรรทัดตรวจในข้อสอบ w1.4b S-1)
const W14B_BUDGET: [string, number, number][] = [[w14bM + "money.ts", 12, 72], [w14bM + "money-core.ts", 2, 34], [w14bM + "refund.ts", 10, 100], [w14bM + "cancel-departure.ts", 2, 6], [w14bM + "booking.ts", 2, 8], [w14bM + "state.ts", 0, 1], [w14bM + "costs.ts", 1, 4], [w14bM + "report-core.ts", 2, 4], [w14bM + "index.ts", 0, 8], ["src/lib/platform/trips-book.ts", 1, 6], ["src/lib/outbox-consumers.ts", 0, 2], ["src/lib/automation/labels.ts", 0, 1]]; // W1.4b งบ −/+
const w14bOver = (f: string, a: number, d: number): boolean => { const g = W14B_BUDGET.find(([x]) => x === f); return !g || d > g[1] || a > g[2]; }; // W1.4b (บริสุทธิ์ · ใช้ในตัวควบคุม)
const w14bRaw = (f: string): boolean => { if (W14B_NEW.includes(f)) return true; const w14bBase = w14bGit(["merge-base", "HEAD", "session/trips"]).trim(); if (!w14bBase) return false; if (/^scripts\/qc-trips-[\w.]+\.mts$/.test(f)) { const w14bD = w14bGit(["diff", "-U0", w14bBase, "--", f]).split("\n"); const w14bA = w14bD.filter((l) => l.startsWith("+") && !l.startsWith("+++")), w14bR = w14bD.filter((l) => l.startsWith("-") && !l.startsWith("---")); return w14bA.length > 0 && w14bA.every((l) => /W1\.?4b|w14b/i.test(l)) && w14bR.length <= w14bA.length; } const [w14bX, w14bY] = w14bGit(["diff", "--numstat", w14bBase, "--", f]).trim().split("\t").map(Number); return W14B_BUDGET.some(([x]) => x === f) && !w14bOver(f, w14bX || 0, w14bY || 0); };
let w14bCtl: boolean | null = null; // W1.4b ตัวควบคุม (positive control): ไฟล์นอกรายการ/เกินงบต้องถูกจับ — ไม่ผ่าน ⇒ w14bAllowed เป็นเท็จทุกไฟล์ (ข้อขอบเขตแดง)
const w14bAllowed = (f: string): boolean => { if (w14bCtl === null) w14bCtl = !w14bRaw(w14bM + "capacity.ts") && !w14bRaw("prisma/schema/trips.prisma") && !w14bRaw("src/lib/core/rbac.ts") && w14bOver(w14bM + "refund.ts", 101, 0) && w14bOver(w14bM + "money.ts", 0, 13) && !w14bOver(w14bM + "refund.ts", 100, 10) && w14bOver(w14bM + "capacity.ts", 1, 0); return w14bCtl && w14bRaw(f); };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const rid = (p: string) => `t16qc_${p}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const SLUG = "trips-t16-";
const EMAIL_PREFIX = "trips-t16-";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const addMs = (d: Date | string, ms: number) => new Date(new Date(d).getTime() + ms);
const isoOf = (v: unknown): string => (v instanceof Date ? v.toISOString() : typeof v === "string" ? new Date(v).toISOString() : String(v));
const halfUp = (a: number, b: number, c: number): number => { const n = BigInt(a) * BigInt(b), d = BigInt(c); return Number((BigInt(2) * n + d) / (BigInt(2) * d)); };
const vatIn = (x: number) => halfUp(x, 700, 10_700);
const THAI = /[฀-๿]/;

// ═══════════════ สเปก (ใบสั่ง T1.6 · a1) ═══════════════
const BASE_SHA = "5953d5061"; // session/trips ตอนเขียนใบ (ผู้คุมตรึงเต็มตอนปล่อย)
const MOD = "src/lib/modules/trips/";
const CORE = MOD + "cancel-departure-core.ts";
const SVC = MOD + "cancel-departure.ts";
const ACTS = MOD + "cancel-departure-actions.ts";
const COMP = "src/components/trips";
const APP = "src/app/app/u/[unitSlug]/trips";
const R = FX.PRODUCT_RACHA;
const ADULT = R.adultSatang, PARK = R.parkAdultSatang, ONE = ADULT + PARK; // 350,000 + 60,000 = 410,000
const NOW = new Date("2027-04-15T05:00:00.000Z");
const NOW0 = new Date("2027-03-01T03:00:00.000Z"); // 10:00 1 มี.ค. — เวลาจองของฟิกซ์เจอร์
const DECIDE_BY = "2027-04-17T16:59:59.999Z";
const DEP_B2 = halfUp(2 * ADULT, 30, 100); // 210,000 (TRIP_ONLY)
const DEP_B11 = halfUp(ONE, 30, 100); // 123,000 (ALL_LINES)
const PROMO_B9 = ADULT - halfUp(ADULT, 1_000, 10_000) + PARK; // 375,000
const HELD_AT_CANCEL = 2 * ONE + DEP_B2 + 3 * ONE + PROMO_B9 + DEP_B11; // 2,758,000
const SLIP_B11 = 50_000;
const HELD_AFTER_SLIP = HELD_AT_CANCEL + SLIP_B11; // 2,808,000
const PENDING_KEYS = ["b1", "b2", "b3", "b4", "b6", "b7", "b8", "b9", "b11"];
const FACADE_FNS = ["cancelDepartureWithBookings", "resolveCancelledBooking", "decideByOf", "cancelOptionsOf", "cancelOutcomeOf", "fullRefundSplitOf", "fullRefundQuoteFromReceipts"];
const FACADE_CONSTS = ["CANCEL_KINDS", "CANCEL_OUTCOMES", "CONSENT_CHANNELS"];
const OPEN_REQ = ["REQUESTED", "QUOTED", "APPROVED", "EXECUTING", "FAILED"];
const SOLD_ST = ["CONFIRMED", "PART_PAID", "PAID", "TRAVELLED", "NO_SHOW"];
const RAW_CODES = ["EXTERNAL", "MIN_NOT_MET", "SHOP_FAULT", "PENDING", "NO_MONEY", "AGENCY_MONEY_HELD", "MOVE_DATE", "REFUND_100", "DEPARTURE_CANCEL", "MOVE_NOT_AVAILABLE_YET"];
/** ไฟล์เดิมที่แก้ได้แบบจำกัด (§1 · a1): [ไฟล์ (หลายไฟล์ = งบรวม), ลบได้สูงสุด, เพิ่มได้สูงสุด (null = ไม่จำกัด)] */
const LIMITED: [string[], number, number | null][] = [
  [["prisma/schema/trips.prisma"], 0, 26] /* ORACLE-EDIT ผู้คุม: +4 ฟิลด์ relation ของ FK RESTRICT 2 ตัวที่ §3 บังคับ */, [["src/lib/core/scope.ts"], 0, 1], [[MOD + "refund.ts"], 6, 70] /* ORACLE-EDIT T1.6 รอบ 5: มติ F3 งบลบ −6 */, [[MOD + "money-core.ts"], 0, 35], [[MOD + "money.ts"], 0, 25], [[MOD + "booking.ts"], 2, 25],
  [[MOD + "capacity.ts", MOD + "capacity-service.ts"], 0, 16], [[MOD + "jobs.ts"], 1, 8], [[MOD + "departure-desk.ts"], 2, 14], [[MOD + "departures.ts"], 0, 4], [[MOD + "departure-screens.ts"], 2, 45], [[MOD + "booking-screens.ts"], 0, 30],
  [["src/lib/platform/trips-self.ts", "src/lib/platform/trips-self-core.ts"], 2, 20], [[`${COMP}/DeparturePanel.tsx`, `${COMP}/DepartureDialogs.tsx`, `${COMP}/BookingsScreen.tsx`, `${COMP}/BookingDrawer.tsx`], 6, 70], /* ORACLE-EDIT ผู้คุม (มติ H3 · H8): */ [[`${COMP}/BookingParts.tsx`], 0, 12], [[`${COMP}/BookingDialogs.tsx`], 4, 14],
  [["src/lib/outbox-consumers.ts"], 0, 3], [["src/lib/automation/labels.ts"], 0, 3], [[MOD + "index.ts"], 0, null], [["src/messages/th/trips.json"], 2, null], [["src/messages/en/trips.json"], 2, null], [["scripts/trips-ui-inventory.json"], 0, null],
];
const LIMITED_SET = new Set(LIMITED.flatMap(([fs]) => fs));
/** ไฟล์ของผู้ร่าง/ผู้คุมในใบนี้ (ไม่นับเป็นการแตะของ builder): ข้อสอบนี้ + ร่าง a2 + ORACLE-EDIT ที่คาด (C9) */
const DRAFTER_FILES = ["scripts/qc-trips-t1.6.mts", "scripts/qc-trips-t1.6a2.draft.txt", "scripts/qc-trips-t1.2.mts", "scripts/qc-trips-t0.7.mts", "scripts/qc-trips-w1.3.mts", "scripts/qc-trips-t1.7.mts", "scripts/visual-trips.mts"];

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => {
  if (!colCache.has(table)) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const needTable = async (t: string) => { if ((await cols(t)).length === 0) throw new AssertFail(`ยังไม่มีตาราง ${t}`); };
const checkLits = async (table: string, col: string): Promise<string[]> => {
  const rows = await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE c.contype = 'c' AND n.nspname = current_schema() AND t.relname = $1`, [table]);
  for (const r of rows) if (r.def.includes(`"${col}"`) || new RegExp(`\\b${col}\\b`).test(r.def)) { const l = [...r.def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1] ?? ""); if (l.length) return l; }
  return [];
};
async function insertRow(table: string, vals: Rec): Promise<string> {
  await needTable(table);
  const v: Rec = { ...vals };
  const names = new Set((await cols(table)).map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of await cols(table)) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    if (t === "text" || t.startsWith("character")) { const l = await checkLits(table, c.column_name); v[c.column_name] = l[0] ?? `qc${hex(4)}`; continue; }
    if (t === "USER-DEFINED") { v[c.column_name] = (await q<{ l: string }>(`SELECT e.enumlabel AS l FROM pg_enum e JOIN pg_type ty ON ty.oid = e.enumtypid WHERE ty.typname = $1 ORDER BY e.enumsortorder LIMIT 1`, [c.udt_name]))[0]?.l ?? null; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}"
      : t.startsWith("timestamp") ? "2027-01-01 00:00:00" : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  return String(v.id ?? "");
}
/** สถานะ migration ของใบ (อ่านสดทุกครั้ง · ไม่ใช้แคช) */
const migState = async (): Promise<{ ok: boolean; why: string }> => {
  const c = (await q<{ c: string }>(`SELECT column_name AS c FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'TripDeparture' AND column_name = ANY($1::text[])`, [["cancelKind", "cancelDecideBy", "cancelOptions"]])).map((r) => r.c);
  const t = (await q(`SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'TripDepartureCancelOutcome'`)).length;
  const miss = [...["cancelKind", "cancelDecideBy", "cancelOptions"].filter((x) => !c.includes(x)).map((x) => `TripDeparture.${x}`), ...(t ? [] : ["ตาราง TripDepartureCancelOutcome"])];
  return { ok: miss.length === 0, why: miss.length ? `ยังไม่มี ${miss.join(" · ")} (ใบ §3)` : "" };
};

// ═══════════════ ร้านชั่วคราว + กวาด ═══════════════
async function tablesWithTenant(): Promise<string[]> {
  const rows = await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`);
  return rows.map((r) => r.t).filter((t) => t !== "Tenant");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  let pending = await tablesWithTenant();
  for (let pass = 0; pass < 16 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } }
    pending = next;
  }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (!us.length) return;
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* ไม่มีคอลัมน์ */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]);
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}
const tenantIds: string[] = [];

// ═══════════════ main ═══════════════
let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips");
  const TR = TRI.mod;
  const SETI = await tryImport("@/lib/core/settings");
  const MONEY = await tryImport("@/lib/modules/trips/money");
  const WAIT = await tryImport("@/lib/modules/trips/waitlist");
  const SELF = await tryImport("@/lib/platform/trips-self");
  const LEVELS = await tryImport("@/lib/staff/levels");
  const STAFFSVC = await tryImport("@/lib/staff/service");
  const needTrips = (): Rec => { if (!TR) throw new AssertFail(`ยังไม่มีโมดูล trips (${TRI.err.slice(0, 120)})`); return TR; };
  const fn = (name: string): AnyFn => { const f = needTrips()[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ยังไม่มี ${name} (T1.6a1 ยังไม่สร้าง)`); return f as AnyFn; };
  const call = async (name: string, ...a: unknown[]): Promise<Rec> => {
    const f = fn(name);
    try { return asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };
  const callF = async (f: unknown, what: string, ...a: unknown[]): Promise<Rec> => {
    ok(typeof f === "function", `ไม่มี ${what}`);
    try { return asRec(await (f as AnyFn)(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };
  const pure = (name: string, ...a: unknown[]): unknown => fn(name)(...a);
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return asRec(r.value) ?? r; };
  const tags = (r: Rec): string[] => [String(r.code ?? ""), String(asRec(r.details)?.reason ?? ""), String(r.reason ?? "")];
  /** ผลพลาด: code (ถ้าให้ reason ต้อง details.reason ตรง) · รหัสเดี่ยวยอมรับที่ code หรือ reason */
  const codeR = (r: Rec, code: string, what: string, reason?: string) => {
    const t = tags(r);
    ok(r.ok === false && (reason ? t[0] === code && (t[1] === reason || t[2] === reason) : t.includes(code)), `${what}: ต้อง ${code}${reason ? ` ${reason}` : ""} ได้ ${fmt(r)}`);
  };
  const replayedOf = (r: Rec) => r.replayed === true || asRec(r.value)?.replayed === true;
  const S = (name: string): AnyFn => { const f = SETI.mod?.[name]; if (typeof f !== "function") throw new AssertFail(`settings ยังไม่มี ${name} (${SETI.err.slice(0, 80)})`); return f as AnyFn; };
  const th = asRec((() => { try { return JSON.parse(read("src/messages/th/trips.json")); } catch { return null; } })()) ?? {};
  const en = asRec((() => { try { return JSON.parse(read("src/messages/en/trips.json")); } catch { return null; } })()) ?? {};
  const flat = (o: Rec, p = ""): Record<string, string> => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (asRec(v) ? Object.entries(flat(asRec(v) ?? {}, `${p}${k}.`)) : [[`${p}${k}`, String(v)]])));
  const fth = flat(th), fen = flat(en);
  const baseJson = (f: string): Record<string, string> => { try { return flat(asRec(JSON.parse(git(["show", `${BASE_SHA}:${f}`]))) ?? {}); } catch { return {}; } };

  // ═══════════════ PC. ตัวควบคุม (ก่อนตั้งร้าน) ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-1", "[บริสุทธิ์] คิดมือ §4.6: เงินที่ถือ ณ ยกเลิก 2,758,000 = 820,000 + 210,000 + 410,000 × 3 + 375,000 + 123,000 · หลังสลิป b11 2,808,000 · b2 pt สัดส่วน snapshot = 30,732 (เหตุ OVER_REFUND · N4) · VAT b1 45,794 · b2 13,738 · decideBy = สิ้นวัน 17 เม.ย. เวลาไทย", () => {
    eq([DEP_B2, DEP_B11, PROMO_B9, HELD_AT_CANCEL, HELD_AFTER_SLIP], [210_000, 123_000, 375_000, 2_758_000, 2_808_000], "ยอด");
    eq([halfUp(DEP_B2, 2 * PARK, 2 * ONE), vatIn(2 * ADULT), vatIn(DEP_B2), halfUp(DEP_B11, PARK, ONE)], [30_732, 45_794, 13_738, 18_000], "สัดส่วน/VAT");
    const ymd = (d: Date, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    const end = new Date(DECIDE_BY);
    eq([ymd(NOW, "Asia/Bangkok"), ymd(end, "Asia/Bangkok"), ymd(addMs(end, 1), "Asia/Bangkok")], ["2027-04-15", "2027-04-17", "2027-04-18"], "เส้นตาย");
  });

  // ═══════════════ ตั้งร้านชั่วคราว ═══════════════
  const tA = rid("tA"), tB = rid("tB"), tC = rid("tC");
  const tD = rid("tD"), uD = rid("uD"), uD0 = rid("uD0"); // ORACLE-EDIT T1.6a2: ร้าน D แยก (งานงวด/เตือนของ MV ไม่แตะฟิกซ์เจอร์ของร้าน A) — สร้างในกลุ่ม MV
  const uA = rid("uA"), uA2 = rid("uA2"), uB = rid("uB"), uC = rid("uC");
  const SLUG_A = `${SLUG}a-${STAMP}`, SHOP_A = `${SLUG}${STAMP}-a`;
  let setupErr = "", settingsErr = "";
  const U: Record<string, { userId: string; tenantId: string; membershipId: string }> = {};
  const PRD: Record<string, { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string>; park: string }> = {};
  const DEP: Record<string, string> = {};
  type Bk = { key: string; id: string; code: string; dep: string; unit: string; tenant: string; token: string; payable: number; phone: string; status: string };
  const BK: Record<string, Bk> = {};
  const REQ: Record<string, string> = {};
  let seq = 0, bkN = 0, PROMO = "";
  const tenantOfUnit = (u: string) => (u === uB ? tB : u === uC ? tC : u === uD || u === uD0 ? tD : tA);
  const ownerOfUnit = (u: string) => (u === uB ? "ob" : u === uC ? "oc" : u === uD || u === uD0 ? "od" : "oa");
  const staff = (o: { unit?: string; now?: Date; who?: string } = {}): Rec => {
    const unit = o.unit ?? uA;
    return { tenantId: tenantOfUnit(unit), unitId: unit, channel: "COUNTER", actor: { kind: "STAFF", userId: String(U[o.who ?? ownerOfUnit(unit)]?.userId ?? "x") }, now: o.now ?? NOW, locale: "th" };
  };
  const sysCtx = (o: { unit?: string; now?: Date } = {}): Rec => ({ tenantId: tenantOfUnit(o.unit ?? uA), unitId: o.unit ?? uA, channel: "COUNTER", actor: { kind: "SYSTEM", job: "qc.t16" }, now: o.now ?? NOW });
  const tc = (tag: string): Rec => { const a = U[tag]; if (!a) throw new AssertFail(`ไม่มีผู้ใช้ชั่วคราว ${tag} (${setupErr || "ยังไม่ตั้ง"})`); return { tenantId: a.tenantId, actorUserId: a.userId }; };
  const mkUser = async (tag: string, tenantId: string, role: string, unitAccess: string[], perms: string[]) => {
    const id = rid(`u${tag}`), mb = rid(`mb${tag}`);
    await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
    await insertRow("Membership", { id: mb, userId: id, tenantId, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(Object.fromEntries(perms.map((p) => [p, true]))), acceptedAt: new Date(), updatedAt: new Date() });
    U[tag] = { userId: id, tenantId, membershipId: mb };
  };
  const mkProd = async (key: string, tenantId: string, unitId: string) => {
    const id = rid(`p${key}`), o = rid(`o${key}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `t16qc-${key}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key}`, en: `Test ${key}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: new Date() });
    await insertRow("TripOption", { id: o, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    const park = await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE",
      name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PARK, CHILD: R.parkChildSatang }), active: true, updatedAt: new Date() });
    for (const [code, amount] of [["ADULT", ADULT], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amount, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key] = { id, opt: o, unit: unitId, tenant: tenantId, pt, park };
  };
  const mkDep = async (key: string, date: string, o: { prod?: string; cap?: number; minPax?: number | null; hm?: string; opt?: string } = {}): Promise<string> => { // ORACLE-EDIT T1.6a2: opt (ตัวเลือกอื่นของสินค้าเดียวกัน · MV-11)
    const p = PRD[o.prod ?? "PR"]; if (!p) throw new AssertFail(`ไม่มีสินค้า ${o.prod ?? "PR"}`);
    const startsAt = new Date(BKK(date, o.hm ?? "08:00").getTime() + (seq++ % 600) * 60_000); const id = rid(`d${key}`.toLowerCase()); // ORACLE-EDIT T1.6a2 รอบ 2: id ตัวพิมพ์เล็ก (keyId ของ notify-core รับ [a-z0-9_-] · MV-4)
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: o.opt ?? p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status: "OPEN", capacity: o.cap ?? 20, sold: 0, held: 0, reserved: 0, minPax: o.minPax ?? null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    DEP[key] = id; return id;
  };
  const lineOf = (dep: string, prod: string, a: number, promo?: string): Rec => {
    const p = PRD[prod] as NonNullable<(typeof PRD)[string]>;
    return { productKind: "TRIP", unitId: p.unit, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: a }], extras: [], ...(promo ? { promoCode: promo } : {}) };
  };
  /** จองด้วยบริการ T0.6 (STAFF bookTripsNow) — PAY_LATER ⇒ CONFIRMED · PAY_NOW ⇒ HOLD */
  const mkBk = async (key: string, depKey: string, o: { prod?: string; a?: number; pay?: "PAY_LATER" | "PAY_NOW"; promo?: string; now?: Date } = {}): Promise<Bk> => {
    const prod = o.prod ?? "PR"; const p = PRD[prod]; if (!p) throw new AssertFail(`ไม่มีสินค้า ${prod}`);
    const dep = DEP[depKey]; if (!dep) throw new AssertFail(`ไม่มีรอบ ${depKey}`);
    const ctx = staff({ unit: p.unit, now: o.now ?? NOW0 }); const lines = [lineOf(dep, prod, o.a ?? 1, o.promo)];
    const quote = V(await call("quoteTrips", ctx, { lines }, {}), `quoteTrips ${key}`);
    bkN++; const phone = `08${String(10_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}`;
    const r = await call("bookTripsNow", ctx, { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `n${hex(6)}`, booker: { name: `ลูกค้าทดสอบ ${bkN}`, phone }, pay: { method: o.pay ?? "PAY_LATER" } }, {});
    ok(r.ok === true, `bookTripsNow ${key}: ${fmt(r)}`); const ref = asArr(r.value)[0] ?? {};
    const row = (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [String(ref.bookingId)]))[0] ?? {};
    const b: Bk = { key, id: String(ref.bookingId), code: String(row.code ?? ref.code), dep, unit: p.unit, tenant: p.tenant, token: String(ref.publicToken ?? ""), payable: num(asRec(asRec(row.policySnapshot)?.totals)?.payableSatang), phone, status: String(row.status) };
    BK[key] = b; return b;
  };
  const bk = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const dues = async (bid: string) => q<Rec>(`SELECT * FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [bid]);
  const evs = async (bid: string, kind?: string) => q<Rec>(`SELECT * FROM "TripMoneyEvent" WHERE "bookingId" = $1 ${kind ? `AND kind = '${kind}'` : ""} ORDER BY "createdAt", id`, [bid]);
  const reqs = async (bid: string) => q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const reqRow = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE id = $1`, [id]))[0] ?? {};
  const depRow = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const outbox = async (type: string, tenantId = tA) => q<{ payload: Rec; idempotencyKey: string; createdAt: Date }>(`SELECT payload, "idempotencyKey", "createdAt" FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = $2 ORDER BY "createdAt", id`, [tenantId, type]).catch(() => []);
  const audits = async (action: string, tenantId = tA) => q<Rec>(`SELECT * FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 ORDER BY "createdAt", id`, [tenantId, action]);
  // ORACLE-EDIT T1.6 รอบ 5 (มติ F1 ตามที่สร้าง): หลังร้านยกเลิก รับเฉพาะ slipId หรือช่องทางธนาคารที่มีเลขอ้างอิง ⇒ ทุกการรับเงินของข้อสอบแนบ reference (ไม่ใส่ = null)
  const pay = async (b: Bk, amount: number, o: { now?: Date; who?: string; key?: string; tender?: string; reference?: string | null } = {}) =>
    call("recordTripPayment", staff({ unit: b.unit, now: o.now ?? addMs(NOW0, 60_000), who: o.who }), { bookingId: b.id, amountSatang: amount, tender: o.tender ?? "PROMPTPAY", idempotencyKey: o.key ?? `p${hex(6)}`, ...(o.reference === null ? {} : { reference: o.reference ?? `QCREF${hex(4)}` }) });
  const payOk = async (b: Bk, amount: number, now?: Date) => V(await pay(b, amount, { now }), `recordTripPayment ${b.key}`);
  const reqRefund = async (b: Bk, o: { now?: Date; reasonKind?: string } = {}) =>
    call("requestTripRefund", staff({ unit: b.unit, now: o.now ?? NOW }), { bookingId: b.id, expectedVersion: num((await bk(b.id)).version), reasonKind: o.reasonKind ?? "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `r${hex(6)}` });
  const decide = async (b: Bk, requestId: unknown, o: { delta?: number; now?: Date } = {}) =>
    call("decideTripRefund", staff({ unit: b.unit, now: o.now ?? NOW }), { requestId, decision: "APPROVE", ...(o.delta !== undefined ? { manualDeltaSatang: o.delta, manualReason: "ปรับยอดทดสอบ" } : {}), idempotencyKey: `d${hex(6)}` });
  const execute = async (b: Bk, requestId: unknown, o: { now?: Date; ctx?: Rec } = {}) => call("executeTripRefund", o.ctx ?? staff({ unit: b.unit, now: o.now ?? NOW }), { requestId, idempotencyKey: `x${hex(6)}` });
  const setV = async (tenantId: string, who: string, changes: Rec[]) => {
    const r = asRec(await S("setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who]?.userId }, { tenantId }, changes, { ackLegalWarn: true })) ?? {};
    ok(r.ok === true, `setSettings: ${fmt(r)}`);
  };
  const unitSet = (unit: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: unit, value });
  const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  /** ค่าคงที่เงิน §16 ข้อ 1–3 ของ T0.7 */
  const moneyInv = async (bid: string): Promise<string[]> => {
    const b = await bk(bid); const bad: string[] = []; const e = await evs(bid);
    const sum = (k: string) => e.filter((x) => x.kind === k).reduce((s, x) => s + num(x.amountSatang), 0);
    if (num(b.paidSatang) !== sum("RECEIVED")) bad.push(`paid ${b.paidSatang} ≠ ΣRECEIVED ${sum("RECEIVED")}`);
    if (num(b.refundedSatang) !== sum("REFUNDED")) bad.push(`refunded ${b.refundedSatang} ≠ ΣREFUNDED ${sum("REFUNDED")}`);
    for (const x of e) if (num(x.amountSatang) - num(x.passThroughSatang) < 0) bad.push(`${x.kind} pt > amount`);
    return bad;
  };
  const seatInv = async (d: string, what: string) => {
    const c = await depRow(d);
    const s = (await q<{ n: number }>(`SELECT COALESCE(sum(i.qty),0)::int AS n FROM "TripBookingItem" i JOIN "TripBooking" b ON b.id = i."bookingId" LEFT JOIN "TripPaxType" p ON p.id = i."paxTypeId"
      WHERE i."departureId" = $1 AND i.active AND i.kind IN ('SEAT','BERTH') AND COALESCE(p."countsCapacity", true) AND b.status = ANY($2::text[])`, [d, SOLD_ST]))[0]?.n ?? -1;
    const h = (await q<{ n: number }>(`SELECT COALESCE(sum("qtyPublic" + "qtyAllot"),0)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d]))[0]?.n ?? -1;
    ok(num(c.sold) === s && num(c.held) === h, `${what} ค่าคงที่ที่นั่ง: sold ${c.sold}/${s} held ${c.held}/${h}`);
  };

  try {
    for (const t of ["TripProduct", "TripPaxType", "TripExtra", "TripDeparture", "TripPrice", "TripPriceRule", "TripBooking", "TripBookingItem", "TripPaymentDue", "TripMoneyEvent", "TripRefundRequest", "TripHold", "TripWaitlist", "TripResource", "TripResourceUse", "TripPassThroughEvidence", "TripPromoRedemption"]) await needTable(t);
    for (const [id, tag] of [[tA, "a"], [tB, "b"], [tC, "c"]] as const) { await insertRow("Tenant", { id, name: `ทดสอบ T1.6 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uA2, tA, "a2"], [uB, tB, "b"], [uC, tC, "c"]] as const)
      await insertRow("BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    const DV = "trips.departure.view", BV = "trips.booking.view";
    await mkUser("oa", tA, "OWNER", ["*"], []); await mkUser("ob", tB, "OWNER", ["*"], []); await mkUser("oc", tC, "OWNER", ["*"], []);
    await mkUser("mg", tA, "MANAGER", [uA], []); await mkUser("mgx", tA, "MANAGER", [uA2], []);
    await mkUser("st", tA, "STAFF", [uA], [DV, BV, "trips.departure.status"]);
    await mkUser("sta", tA, "STAFF", [uA], [DV, BV, "trips.departure.status", "trips.refund.approve"]);
    await mkUser("wild", tA, "STAFF", [uA], ["trips.*"]);
    await mkUser("req", tA, "STAFF", [uA], [DV, BV, "trips.refund.request"]);
    await mkUser("cxl", tA, "STAFF", [uA], [DV, BV, "trips.booking.cancel"]);
    await mkUser("pay", tA, "STAFF", [uA], [DV, BV, "trips.payment.record"]);
    await mkUser("exe", tA, "STAFF", [uA], [DV, BV, "trips.refund.execute"]); // ORACLE-EDIT T1.6 รอบ 6 (H1): ผู้มีแต่สิทธิ์บันทึกโอนคืน // ORACLE-EDIT T1.6 รอบ 4 (F1): ผู้มีแต่สิทธิ์รับเงิน
    await mkUser("use", tA, "STAFF", [uA], []); await mkUser("view", tA, "STAFF", [uA], []);
    await mkUser("none", tA, "STAFF", [uA], []);
    await mkProd("PR", tA, uA); await mkProd("PR2", tA, uA); await mkProd("PA2", tA, uA2); await mkProd("PB", tB, uB); await mkProd("PC", tC, uC);
    PROMO = `T16OFF${hex(2)}`.toUpperCase();
    await insertRow("TripPriceRule", { id: rid("ru"), tenantId: tA, unitId: uA, productId: null, kind: "PROMO_CODE", code: PROMO, params: JSON.stringify({ kind: "PROMO_CODE", code: PROMO, discountBp: 1_000, maxUses: 50 }), priority: 0, active: true, usedCount: 0, updatedAt: new Date() });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  try {
    if (!setupErr) {
      await setV(tA, "oa", [unitSet(uA, "trips.tax.vatRegistered", VATREG), unitSet(uA2, "trips.tax.vatRegistered", VATREG), unitSet(uA, "trips.pay.depositPct", 30), unitSet(uA, "trips.pay.balanceDueDaysBefore", 20),
        unitSet(uA, "trips.cancel.shopCancelRefund", { EXTERNAL: 50, MIN_NOT_MET: 100, SHOP_FAULT: 100 }),
        unitSet(uA, "trips.pay.overdueAction", "AUTO_RELEASE"), // ORACLE-EDIT T1.6 รอบ 3 (GD-1): ค่านี้ถูกจดลง snapshot ตอนจอง (money.ts markTripDueOverdue อ่านจาก snapshot) ⇒ ต้องตั้งก่อนจองฟิกซ์เจอร์ทุกใบ — เดิมตั้งชั่วคราวใน GD-1 หลังจอง ⇒ ตัวควบคุมไม่เคยยิง unitSet(uA, "payments.receiver", { promptpayId: "0812345678", displayName: "ร้านทดสอบ T1.6" }),
        unitSet(uA, "trips.public.bookingEnabled", true), unitSet(uA, "trips.public.shopContact", { phone: "076-000-316", line: "@t16qc", address: "16 ถนนทดสอบ ภูเก็ต" }), // ทางลูกค้า (W1.3) ของ PC-9/RF-3
        { key: "trips.cancel.shopCancelOptions", scope: "PRODUCT", scopeId: PRD.PR2?.id, value: { options: ["MOVE_DATE"], autoRefundAfterDays: 0 } }]);
      await setV(tB, "ob", [unitSet(uB, "trips.tax.vatRegistered", VATREG)]);
      await setV(tC, "oc", [unitSet(uC, "trips.tax.vatRegistered", VATREG), unitSet(uC, "trips.pay.depositPct", 30), unitSet(uC, "trips.pay.balanceDueDaysBefore", 20)]);
    }
  } catch (e) { settingsErr = errMsg(e); console.log(`  ⚠️ ตั้งค่าตั้งไม่สำเร็จ: ${settingsErr}`); }
  const needSetup = () => { needTrips(); ok(!setupErr, `ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); ok(!settingsErr, `ตั้งค่าตั้งไม่สำเร็จ: ${settingsErr}`); };

  // ── ฟิกซ์เจอร์ §4.6 (ผ่านบริการจริง) ──
  let fixErr = "";
  const RU: Record<string, string> = {};
  try {
    needSetup();
    const dC = await mkDep("C", "2027-04-20");
    const dT = await mkDep("T", "2027-04-21");
    await insertRow("TripPrice", { id: rid("prT"), tenantId: tA, unitId: uA, productId: PRD.PR?.id, optionId: null, paxTypeId: PRD.PR?.pt.ADULT, cabinTypeId: null, seasonId: null, departureId: dT, currency: "THB", amountMinor: 400_000, weekdayMask: null, priority: 10, updatedAt: new Date() });
    await mkDep("Q", "2027-04-22"); await mkDep("V", "2027-04-23", { cap: 10 }); await mkDep("V2", "2027-04-24", { cap: 10 });
    await mkDep("S", "2027-04-15", { cap: 10 }); // เริ่ม 08:xx เวลาไทย = ก่อน NOW
    await mkDep("M", "2027-04-25", { minPax: 8 }); await mkDep("M0", "2027-04-25", { minPax: 8, hm: "13:00" }); await mkDep("A", "2027-04-27");
    await mkDep("X", "2027-04-20", { prod: "PA2" }); await mkDep("B", "2027-04-20", { prod: "PB" }); await mkDep("CC", "2027-04-20", { prod: "PC" });
    // dC: b1 b2 b3 b4 b6 b7 b8 b9 b11 (ยืนยันแล้ว) · b10 ยกเลิกก่อน · h1 p1 ถือที่
    await payOk(await mkBk("b1", "C", { a: 2 }), 2 * ONE);
    const b2 = await mkBk("b2", "C", { a: 2 }); await payOk(b2, num((await dues(b2.id))[0]?.amountSatang));
    await mkBk("b3", "C");
    const b4 = await mkBk("b4", "C", { a: 2 });
    await pool.query(`UPDATE "TripBooking" SET "collectMode" = 'AGENT', "agentAccountId" = $2, "contactRoute" = 'VIA_AGENT' WHERE id = $1`, [b4.id, `t16-agent-${STAMP}`]); // แถวตรง (A1.4)
    const b6 = await mkBk("b6", "C"); await payOk(b6, ONE);
    await insertRow("TripPassThroughEvidence", { id: rid("ev"), tenantId: tA, unitId: uA, departureId: dC, bookingId: b6.id, extraKind: "PARK_FEE", paidToPayee: "กรมอุทยาน", amountSatang: PARK, paidAt: addMs(NOW0, DAY), fileIds: [], updatedAt: new Date() }); // แถวตรง
    const b7 = await mkBk("b7", "C"); await payOk(b7, ONE);
    REQ.b7old = String(V(await reqRefund(b7, { now: addMs(NOW, -DAY) }), "คำขอ b7 CUSTOMER").requestId);
    const b8 = await mkBk("b8", "C"); await payOk(b8, ONE);
    REQ.b8old = String(V(await reqRefund(b8, { now: addMs(NOW, -DAY), reasonKind: "EXTERNAL" }), "คำขอ b8 EXTERNAL").requestId);
    V(await decide(b8, REQ.b8old, { now: addMs(NOW, -DAY) }), "อนุมัติ b8");
    const b9 = await mkBk("b9", "C", { promo: PROMO }); await payOk(b9, b9.payable);
    await setV(tA, "oa", [unitSet(uA, "trips.pay.depositBase", "ALL_LINES")]);
    const b11 = await mkBk("b11", "C");
    await setV(tA, "oa", [unitSet(uA, "trips.pay.depositBase", "TRIP_ONLY")]);
    await payOk(b11, num((await dues(b11.id))[0]?.amountSatang));
    const b10 = await mkBk("b10", "C"); await payOk(b10, ONE);
    const r10 = V(await reqRefund(b10, { now: BKK("2027-03-28", "10:00") }), "คำขอ b10"); V(await decide(b10, r10.requestId, { now: BKK("2027-03-28", "10:00") }), "อนุมัติ b10");
    V(await execute(b10, r10.requestId, { now: BKK("2027-03-28", "10:05") }), "โอนคืน b10");
    const h1 = await mkBk("h1", "C", { pay: "PAY_NOW", now: addMs(NOW, -5 * 60_000) });
    const p1 = await mkBk("p1", "C", { pay: "PAY_NOW", now: addMs(NOW, -5 * 60_000) });
    await pool.query(`UPDATE "TripHold" SET "expiresAt" = $2 WHERE "bookingId" = ANY($1::text[]) AND status = 'ACTIVE'`, [[h1.id, p1.id], addMs(NOW, DAY)]); // แถวตรง: ถือที่ยังไม่หมดเวลาตลอดข้อสอบ
    await pool.query(`UPDATE "TripBooking" SET status = 'PENDING' WHERE id = $1`, [p1.id]); await pool.query(`UPDATE "TripHold" SET purpose = 'SHOP_CONFIRM' WHERE "bookingId" = $1`, [p1.id]); // แถวตรง (คำขอจอง)
    RU.w1 = await insertRow("TripWaitlist", { id: rid("wl"), tenantId: tA, unitId: uA, departureId: dC, partyId: null, channel: "WEB", qty: 2, status: "WAITING", updatedAt: new Date() });
    for (const k of ["C", "V"] as const) {
      const d = await depRow(DEP[k] as string); const res = await insertRow("TripResource", { id: rid("rs"), tenantId: tA, unitId: uA, kind: "BOAT", name: `เรือทดสอบ ${k}`, seats: 30, active: true, updatedAt: new Date() });
      RU[k] = await insertRow("TripResourceUse", { id: rid("rsu"), tenantId: tA, unitId: uA, resourceId: res, departureId: DEP[k], startsAt: d.startsAt, endsAt: d.endsAt, active: true, updatedAt: new Date() });
    }
    // รอบอื่น
    for (const k of ["q1", "q2", "q3", "q4"]) await payOk(await mkBk(k, "Q"), ONE);
    await mkBk("s1", "S"); await mkBk("m1", "M");
    const b12 = await mkBk("b12", "A", { a: 2 }); await payOk(b12, 100_000);
    await pool.query(`UPDATE "TripBooking" SET "collectMode" = 'AGENT', "agentAccountId" = $2, "contactRoute" = 'VIA_AGENT' WHERE id = $1`, [b12.id, `t16-agent-${STAMP}`]); // แถวตรง (A1.4 · เอเจนซี่มีเงิน)
    await payOk(await mkBk("x1", "X", { prod: "PA2" }), ONE); await payOk(await mkBk("y1", "B", { prod: "PB" }), ONE);
    const cc = await mkBk("cc1", "CC", { prod: "PC", a: 2 }); await payOk(cc, num((await dues(cc.id))[0]?.amountSatang));
  } catch (e) { fixErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์ไม่สำเร็จ: ${fixErr}`); }
  const needFix = () => { needSetup(); ok(!fixErr, `ฟิกซ์เจอร์ไม่สำเร็จ: ${fixErr}`); };
  const B = (k: string): Bk => { const b = BK[k]; if (!b) throw new AssertFail(`ไม่มีการจองฟิกซ์เจอร์ ${k} (${fixErr || "ยังไม่สร้าง"})`); return b; };
  const D = (k: string): string => { const d = DEP[k]; if (!d) throw new AssertFail(`ไม่มีรอบ ${k}`); return d; };

  // ── ตัวเรนเดอร์ / ตัวเรียก action / หน้า ──
  const req = createRequire(import.meta.url);
  let renderErr = "";
  const RX = (() => { try { return { intl: req("next-intl") as Rec, arc: req("next/dist/shared/lib/app-router-context.shared-runtime.js") as Rec, react: req("react") as Rec, rds: req("react-dom/server") as Rec }; } catch (e) { renderErr = errMsg(e); return null; } })();
  const unent = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const decode = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const wrap = (el: unknown, locale: "th" | "en"): string => {
    const ce = RX?.react.createElement as AnyFn; const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
    return String((RX?.rds.renderToStaticMarkup as AnyFn)(ce(asRec(RX?.arc.AppRouterContext)?.Provider, { value: router }, ce(RX?.intl.NextIntlClientProvider, { locale, messages: { trips: locale === "th" ? th : en }, timeZone: "Asia/Bangkok" }, el))));
  };
  const render = (comp: unknown, props: Rec, locale: "th" | "en" = "th"): string => {
    ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`); ok(typeof comp === "function", "ไม่มีคอมโพเนนต์");
    return wrap((RX?.react.createElement as AnyFn)(comp, props), locale);
  };
  const byTestid = (html: string, id: string): string => {
    const i = html.indexOf(`data-testid="${id}"`); if (i < 0) return "";
    const st0 = html.lastIndexOf("<", i); const tag = /^<(\w+)/.exec(html.slice(st0))?.[1] ?? "div";
    if (/^(input|img|br|hr|meta|link)$/.test(tag)) return html.slice(st0, html.indexOf(">", i) + 1);
    let depth = 0; const re = new RegExp(`<(/?)${tag}\\b[^>]*?(/?)>`, "g"); re.lastIndex = st0;
    for (let m = re.exec(html); m; m = re.exec(html)) { if (m[2]) continue; depth += m[1] ? -1 : 1; if (depth === 0) return html.slice(st0, m.index + m[0].length); }
    return html.slice(st0);
  };
  const has = (html: string, id: string) => html.includes(`data-testid="${id}"`);
  const hrefOf = (html: string, id: string): string | null => { const t = byTestid(html, id); const m = /^<a\b[^>]*\shref="([^"]*)"/.exec(t); return m ? decode(m[1] ?? "") : null; };
  const nextWork = (await tryImport("next/dist/server/app-render/work-async-storage.external.js")).mod as Rec | null;
  const nextWorkUnit = (await tryImport("next/dist/server/app-render/work-unit-async-storage.external.js")).mod as Rec | null;
  const nextCookies = (await tryImport("next/dist/server/web/spec-extension/cookies.js")).mod as Rec | null;
  const ENV = await tryImport("@/lib/env");
  const HASH = await tryImport("@/lib/core/hash");
  const SESSION_COOKIE = asRec(ENV.mod)?.secureCookies === false ? "shark_session" : "__Host-shark_session";
  const cookieOf: Record<string, string> = {};
  const sessionCookie = async (tag: string): Promise<string> => {
    needSetup();
    ok(asRec(nextWork?.workAsyncStorage) && asRec(nextWorkUnit?.workUnitAsyncStorage) && typeof nextCookies?.RequestCookies === "function", "ตั้งขอบเขตคำขอของ Next ไม่ได้ (โมดูลภายในของ next หาย)");
    if (!cookieOf[tag]) {
      const token = `t16ac${randomBytes(24).toString("hex")}`; const sha = HASH.mod?.sha256 as AnyFn | undefined; ok(typeof sha === "function", "ไม่มี sha256");
      await insertRow("Session", { id: rid("ss"), userId: U[tag]?.userId, tokenHash: String((sha as AnyFn)(token)), idleExpiresAt: new Date(Date.now() + DAY), expiresAt: new Date(Date.now() + DAY), createdAt: new Date() });
      cookieOf[tag] = `${SESSION_COOKIE}=${token}; shark_tenant=${U[tag]?.tenantId}`;
    }
    return cookieOf[tag];
  };
  const inRequest = async (tag: string, path: string, phase: "action" | "render", g: () => unknown): Promise<unknown> => {
    const cookie = await sessionCookie(tag);
    const reqq = new Request(`http://qc.local${path}`, { headers: { cookie, "user-agent": "qc-t16" } });
    const jar = new (nextCookies?.RequestCookies as new (h: Headers) => unknown)(reqq.headers);
    const workStore = { route: path, page: `${path}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const unitStore = { type: "request", phase, implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: reqq.headers, draftMode: undefined, rootParams: {}, url: { pathname: path, search: "" } };
    const run = (s: Rec | null, store: unknown, h: () => unknown) => (s?.run as (st1: unknown, h1: () => unknown) => unknown).call(s, store, h);
    return run(asRec(nextWork?.workAsyncStorage), workStore, () => run(asRec(nextWorkUnit?.workUnitAsyncStorage), unitStore, g));
  };
  const runAction = async (f: unknown, tag: string, path: string, args: unknown[]): Promise<Rec> => {
    ok(typeof f === "function", "ไม่มี action");
    try { return asRec(await inRequest(tag, path, "action", () => (f as AnyFn)(...args))) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), digest: String(asRec(e)?.digest ?? "") }; }
  };
  /** ORACLE-EDIT T1.10d: แก้ค่า async server component (ตัว element และ element ที่อยู่ใน props) แบบที่ RSC ทำ ก่อนส่ง renderToStaticMarkup */
  const resolveAsyncEls = async (node: unknown, depth = 0): Promise<unknown> => {
    const R = RX?.react; if (!R || depth > 60) return node;
    if (Array.isArray(node)) return Promise.all(node.map((n) => resolveAsyncEls(n, depth + 1)));
    if (!(R.isValidElement as AnyFn)(node)) return node;
    const e = node as { type: unknown; props: Rec };
    if (typeof e.type === "function" && (e.type as AnyFn).constructor?.name === "AsyncFunction") {
      try { return await resolveAsyncEls(await (e.type as AnyFn)(e.props ?? {}), depth + 1); }
      catch (x) {
        // next-intl/server นอก RSC (tsx ไม่มีเงื่อนไข react-server) ⇒ getTranslations โยนข้อนี้เสมอ — แทนด้วยเครื่องหมาย (แบบ qc-trips-t1.9b) · ข้อผิดอื่นโยนต่อ
        if (!/not supported in Client Components/.test(errMsg(x))) throw x;
        return (R.createElement as AnyFn)("span", { "data-qc-async-server": String((e.type as AnyFn).name || "anonymous") });
      }
    }
    let changed = false; const np: Rec = {};
    for (const [k, v] of Object.entries(e.props ?? {})) {
      if (Array.isArray(v) || (R.isValidElement as AnyFn)(v)) { const nv = await resolveAsyncEls(v, depth + 1); np[k] = nv; changed = true; }
    }
    return changed ? (R.cloneElement as AnyFn)(node, np) : node;
  };
  const pageAt = async (route: "departures" | "bookings", sp: Record<string, string>, tag = "oa", locale: "th" | "en" = "th"): Promise<string> => {
    const PG = await tryImport(`@/app/app/u/[unitSlug]/trips/${route}/page`); ok(typeof PG.mod?.default === "function", `ไม่มีหน้า ${route} (${PG.err.slice(0, 100)})`); ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`);
    let el: unknown;
    // ORACLE-EDIT T1.10d (9 ธ.ค. 2569): T1.10 รอบ d ส่ง <ImportEntry> (async server component · getTranslations) เป็น prop importEntry ของหน้าจอ client —
    //   RSC จริงรอ async component ได้ แต่ renderToStaticMarkup (sync) ของตัวช่วยไม่ได้ ⇒ "A component suspended while responding to synchronous input" ⇒ PC-9 แดงเพราะตัวช่วย
    //   แก้: แก้ค่า async server component ในต้นไม้ (รวม element ใน props) ก่อนเรนเดอร์ ภายในบริบทคำขอเดียวกัน (แบบ RSC) · สิ่งที่ PC-9 ตรวจคงเดิม
    try { el = await inRequest(tag, `/app/u/${SLUG_A}/trips/${route}`, "render", async () => resolveAsyncEls(await (PG.mod?.default as AnyFn)({ params: Promise.resolve({ unitSlug: SLUG_A }), searchParams: Promise.resolve(sp) }))); }
    catch (e) { throw new AssertFail(`หน้า throw (notFound/redirect?): ${errMsg(e).slice(0, 80)} ${String(asRec(e)?.digest ?? "")}`); }
    return wrap(el, locale);
  };
  const DRAWER = await tryImport("@/components/trips/BookingDrawer");
  const drawerAt = async (tag: string, b: Bk, now: Date, locale: "th" | "en" = "th"): Promise<string> => {
    const r = await call("loadBookingDetailVM", tc(tag), { unitId: b.unit, bookingId: b.id }, { now }); ok(r.ok === true, `loadBookingDetailVM ${b.key}: ${fmt(r)}`);
    const whens = needTrips().BOOKING_LIST_WHENS as string[] | undefined;
    const qy = { q: null, product: null, when: whens?.[0] ?? "upcoming", date: null, channel: "", chip: "all", dep: null, b: b.id, view: "list", day: null };
    return render(DRAWER.mod?.default, { unitSlug: SLUG_A, vm: r.vm, base: `/app/u/${SLUG_A}/trips/bookings`, q: qy, channels: needTrips().DEPARTURE_SELL_CHANNELS ?? [] }, locale);
  };
  const measure = async (f: () => Promise<unknown>): Promise<{ n: number; r: unknown }> => {
    sqlLog = []; counting = true;
    try { const r = await f(); return { n: realSql().length, r }; } finally { counting = false; }
  };
  // ทางลูกค้า (W1.3): verify → grant → quote/cancel
  const PUBI = await tryImport("@/lib/platform/trips-public"); let ipN = 0;
  const sfn = (name: string): AnyFn => { const f = SELF.mod?.[name]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${name} ใน platform/trips-self (${SELF.err.slice(0, 80)})`); return f as AnyFn; };
  const selfQuote = async (b: Bk, now: Date): Promise<Rec> => {
    const nonce = sfn("issueSelfFormNonce")({ now: addMs(now, -60_000), scope: { tenantId: b.tenant, purpose: "verify", token: b.token } });
    const bck = PUBI.mod?.bookClientKey; ok(typeof bck === "function", `ไม่มี bookClientKey (${PUBI.err.slice(0, 80)})`); // ORACLE-EDIT (ผู้คุม 26 พ.ย.): กุญแจเครื่องจาก IP แบบ qc-trips-w1.3 (เดิม NO_CLIENT)
    ipN++; const ck = String((bck as AnyFn)(`100.66.16.${ipN & 255}`));
    const v = asRec(await sfn("verifyBookSelf")({ shop: SHOP_A, token: b.token, form: { phone: b.phone, nonce }, clientKey: ck }, { now: addMs(now, -30_000) })) ?? {};
    ok(v.ok === true && typeof v.grant === "string", `verifyBookSelf ${b.key}: ${fmt(v)}`);
    try { return asRec(await sfn("quoteBookSelfCancel")({ shop: SHOP_A, token: b.token, grant: v.grant, clientKey: ck }, { now })) ?? {}; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };

  // ═══════════════ PC (ต่อ) — ของเดิมที่ใบนี้พึ่ง (เขียวทั้งก่อนและหลังงาน) ═══════════════
  console.log("\n── PC (ต่อ): ฟิกซ์เจอร์ + ของเดิม ──");
  await st("PC-2", "[บริการ] ทางเดิม: cancelDeparture บน dC ⇒ HAS_BOOKINGS ไม่เขียน (departures.ts:1115) · บน dV (ว่าง) ⇒ CANCELLED + releaseUsesTx ปิด TripResourceUse ของรอบ (departures.ts:1116)", async () => {
    needFix(); const v0 = await depRow(D("C"));
    const r = await call("cancelDeparture", tc("oa"), { unitId: uA, departureId: D("C"), reason: "ทดสอบทางเดิม" }, { now: NOW }); codeR(r, "HAS_BOOKINGS", "dC");
    eq([(await depRow(D("C"))).version, (await depRow(D("C"))).status], [v0.version, v0.status], "dC ไม่เปลี่ยน");
    V(await call("cancelDeparture", tc("oa"), { unitId: uA, departureId: D("V"), reason: "ทดสอบทางเดิม" }, { now: NOW }), "dV");
    eq([(await depRow(D("V"))).status, (await q<Rec>(`SELECT active FROM "TripResourceUse" WHERE id = $1`, [RU.V]))[0]?.active], ["CANCELLED", false], "dV + ทรัพยากร");
  });
  await st("PC-3", "[บริการ] ของเดิม (เหตุของ B3): requestTripRefund เหตุ EXTERNAL บน q1 (รอบปกติ) ⇒ refundBp 5000 ตาม T21 ของ snapshot (ยอด < ที่จ่าย) · decideTripRefund ปรับลบได้ (refund.ts:525–535) — RF-3/RF-6 กลับข้อนี้บนรอบที่ร้านยกเลิก", async () => {
    needFix(); const b = B("q1"); const r = V(await reqRefund(b, { reasonKind: "EXTERNAL" }), "ยื่น EXTERNAL");
    const row = await reqRow(String(r.requestId)); eq([asRec(row.computed)?.refundBp, num(row.amountSatang) < ONE], [5_000, true], "50%");
    V(await decide(b, r.requestId, { delta: -1_000 }), "ปรับลบ"); eq((await reqRow(String(r.requestId))).status, "APPROVED", "อนุมัติ");
  });
  await st("PC-4", "[บริการ] ของเดิม (เหตุของ B2): คำขอ EXTERNAL อนุมัติแล้วของ q2 + เพิ่ม TripPassThroughEvidence ⇒ executeTripRefund ⇒ STATE_CONFLICT QUOTE_REFRESHED ยอดใหม่ต่ำลง (requoteApproved refund.ts:848)", async () => {
    needFix(); const b = B("q2"); const r = V(await reqRefund(b, { reasonKind: "EXTERNAL" }), "ยื่น"); V(await decide(b, r.requestId), "อนุมัติ"); const a0 = num((await reqRow(String(r.requestId))).amountSatang);
    await insertRow("TripPassThroughEvidence", { id: rid("ev"), tenantId: tA, unitId: uA, departureId: b.dep, bookingId: b.id, extraKind: "PARK_FEE", paidToPayee: "กรมอุทยาน", amountSatang: PARK, paidAt: addMs(NOW, -HOUR), fileIds: [], updatedAt: new Date() });
    const x = await execute(b, r.requestId); codeR(x, "STATE_CONFLICT", "execute", "QUOTE_REFRESHED");
    ok(num(asRec(x.details)?.amountSatang) < a0, `ยอดใหม่ ${fmt(x.details)} ต้องต่ำกว่า ${a0}`);
  });
  await st("PC-5", "[บริการ+งาน] ของเดิม (เหตุของ B1): changeTripBooking q3 (จ่ายแล้ว) → dT (ราคาเฉพาะรอบ 4,000) ⇒ STATE_CONFLICT PRICE_CHANGED_AFTER_PAYMENT (booking.ts:1710) · runPaymentDue ณ NOW ของร้านควบคุม C เลือกงวดที่เลยกำหนดของ cc1 (แบบ b2) ⇒ OVERDUE (jobs.ts:268)", async () => {
    needFix(); const b = B("q3"); const ctx = staff(); const ln = lineOf(D("T"), "PR", 1);
    const quote = V(await call("quoteTrips", ctx, { lines: [ln] }, {}), "quote");
    codeR(await call("changeTripBooking", ctx, { bookingId: b.id, expectedVersion: num((await bk(b.id)).version), line: ln, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `m${hex(6)}` }, {}), "STATE_CONFLICT", "เปลี่ยนรอบ", "PRICE_CHANGED_AFTER_PAYMENT");
    eq((await bk(b.id)).departureId, D("Q"), "ไม่ย้าย");
    const j = asRec(await fn("runPaymentDue")(NOW, { tenantIds: [tC] })) ?? {}; ok(num(j.overdue) >= 1, `runPaymentDue: ${fmt(j)}`);
    ok((await dues(B("cc1").id)).some((d) => d.status === "OVERDUE"), `งวด cc1: ${fmt((await dues(B("cc1").id)).map((d) => d.status))}`);
  });
  await st("PC-6", "[บริการ] ของเดิม: moneyBookingGate ปฏิเสธการจองเอเจนซี่ (money.ts:113–117 · FORBIDDEN AGENCY_NOT_ENABLED) · recordTripPayment บน b4 (เอเจนซี่) ⇒ FORBIDDEN · executeTripRefund ด้วยผู้กระทำ SYSTEM ⇒ FORBIDDEN", async () => {
    needFix(); const gate = MONEY.mod?.moneyBookingGate; ok(typeof gate === "function", "ไม่มี moneyBookingGate");
    codeR(asRec((gate as AnyFn)({ collectMode: "AGENT", agentAccountId: "x", currency: "THB" })) ?? {}, "FORBIDDEN", "gate", "AGENCY_NOT_ENABLED");
    codeR(await pay(B("b4"), 1_000, { now: addMs(NOW, -HOUR) }), "FORBIDDEN", "รับเงินเอเจนซี่");
    const rq = (await reqs(B("q1").id)).find((x) => x.status === "APPROVED"); ok(rq, "ไม่มีคำขอ APPROVED ของ q1 (PC-3)");
    codeR(await execute(B("q1"), rq?.id, { ctx: sysCtx() }), "FORBIDDEN", "execute SYSTEM");
  });
  await st("PC-7", "[ฐาน] ฟิกซ์เจอร์สอดคล้องจากแถวดิบ: สถานะ b1 PAID b2 PART_PAID b3 b4 CONFIRMED b6–b9 PAID b11 PART_PAID b10 CANCELLED h1 HOLD p1 PENDING · ยอดจ่าย 820,000/210,000/0/0/410,000×3/375,000/123,000 · dC sold 12 held 2 (ค่าคงที่ที่นั่ง) · b7 QUOTED CUSTOMER · b8 APPROVED EXTERNAL 235,000 · b9 โปรโมชัน ACTIVE · b6 มีหลักฐาน · ค่าคงที่เงินทุกการจอง · รายการรอ WAITING 2 · ทรัพยากร active", async () => {
    needFix(); const bad: string[] = [];
    const want: [string, string, number][] = [["b1", "PAID", 2 * ONE], ["b2", "PART_PAID", DEP_B2], ["b3", "CONFIRMED", 0], ["b4", "CONFIRMED", 0], ["b6", "PAID", ONE], ["b7", "PAID", ONE], ["b8", "PAID", ONE], ["b9", "PAID", PROMO_B9], ["b11", "PART_PAID", DEP_B11], ["b10", "CANCELLED", ONE], ["h1", "HOLD", 0], ["p1", "PENDING", 0]];
    for (const [k, s, p] of want) { const r = await bk(B(k).id); if (r.status !== s || num(r.paidSatang) !== p) bad.push(`${k} ${r.status}/${r.paidSatang}`); const mi = await moneyInv(B(k).id); if (mi.length) bad.push(`${k}: ${mi.join(",")}`); }
    const d = await depRow(D("C")); if (num(d.sold) !== 12 || num(d.held) !== 2) bad.push(`dC sold ${d.sold} held ${d.held}`);
    await seatInv(D("C"), "dC");
    const r7 = await reqRow(REQ.b7old ?? ""), r8 = await reqRow(REQ.b8old ?? "");
    if (r7.status !== "QUOTED" || r7.reasonKind !== "CUSTOMER") bad.push(`b7 คำขอ ${r7.status}/${r7.reasonKind}`);
    if (r8.status !== "APPROVED" || r8.reasonKind !== "EXTERNAL" || num(r8.amountSatang) !== halfUp(ADULT, 50, 100) + PARK) bad.push(`b8 คำขอ ${r8.status}/${r8.reasonKind}/${r8.amountSatang}`);
    if ((await q<Rec>(`SELECT status FROM "TripPromoRedemption" WHERE "bookingId" = $1`, [B("b9").id])).map((x) => x.status).join() !== "ACTIVE") bad.push("b9 โปรโมชัน");
    if ((await q(`SELECT 1 FROM "TripPassThroughEvidence" WHERE "bookingId" = $1`, [B("b6").id])).length !== 1) bad.push("b6 หลักฐาน");
    if ((await q<Rec>(`SELECT status, qty FROM "TripWaitlist" WHERE id = $1`, [RU.w1])).map((x) => `${x.status}/${x.qty}`).join() !== "WAITING/2") bad.push("รายการรอ");
    if ((await q<Rec>(`SELECT active FROM "TripResourceUse" WHERE id = $1`, [RU.C]))[0]?.active !== true) bad.push("ทรัพยากร dC");
    const holds = await q<Rec>(`SELECT purpose, status FROM "TripHold" WHERE "bookingId" = ANY($1::text[]) ORDER BY purpose`, [[B("h1").id, B("p1").id]]);
    if (holds.map((h) => `${h.purpose}/${h.status}`).join() !== "PAYMENT/ACTIVE,SHOP_CONFIRM/ACTIVE") bad.push(`ถือที่ ${fmt(holds)}`);
    const b11d = await dues(B("b11").id); if (num(b11d[0]?.passThroughSatang) !== 18_000) bad.push(`b11 มัดจำ ALL_LINES pt ${b11d[0]?.passThroughSatang}`);
    const b2r = (await evs(B("b2").id, "RECEIVED"))[0]; if (num(b2r?.passThroughSatang) !== 0) bad.push(`b2 ใบรับ pt ${b2r?.passThroughSatang} (ต้อง 0 · TRIP_ONLY)`);
    const ag = await q<Rec>(`SELECT "collectMode", "paidSatang" FROM "TripBooking" WHERE id = ANY($1::text[]) ORDER BY "paidSatang"`, [[B("b4").id, B("b12").id]]);
    if (ag.map((x) => `${x.collectMode}/${x.paidSatang}`).join() !== "AGENT/0,AGENT/100000") bad.push(`เอเจนซี่ ${fmt(ag)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("PC-8", `ℹ️ scope: [โค้ด] ตัวช่วยขอบเขต: BASE ${BASE_SHA} มีจริง · trips-main-merge positive control (ไฟล์ main ที่ TRIPS ไม่แตะ ⇒ true) · negative control (ไฟล์ของใบนี้ ⇒ false)`, () => scopeInfo("PC-8", () => {
    ok(git(["cat-file", "-t", BASE_SHA]).trim() === "commit", `หา BASE ${BASE_SHA} ไม่เจอ`);
    const pos = ["src/lib/modules/kanban/", "src/lib/modules/crm/", "src/lib/modules/member/", "src/lib/"].flatMap((d) => git(["ls-tree", "-r", "--name-only", TRIPS_MAIN_MERGE_SHA, d]).split("\n").filter(Boolean).slice(0, 40))
      .find((f) => git(["diff", "--name-only", TRIPS_MAIN_MERGE_SHA, "--", f]).trim() === "" && git(["diff", "--name-only", BASE_SHA, "--", f]).trim() === "");
    ok(pos, "หาไฟล์ควบคุมบน main ไม่ได้"); eq(fromMainMerge(ROOT, String(pos)), true, `positive ${pos}`);
    eq([fromMainMerge(ROOT, "ledger/trips-briefs/T1.6.md"), fromMainMerge(ROOT, SVC), fromMainMerge(ROOT, MOD + "refund.ts")], [false, false, false], "negative");
  }));
  await st("PC-9", "[action+หน้า+บริการ] ตัวช่วยของข้อสอบทำงานกับของเดิม: cancelDepartureScreenAction ใน dV2 (ว่าง) โดย OWNER ⇒ CANCELLED · โดย none ⇒ FORBIDDEN/ForbiddenError · หน้า /trips/departures?dep=dQ เรนเดอร์ trips-dep-panel · ลิ้นชัก q1 เรนเดอร์ trips-bk-detail · หน้า /trips/bookings เรนเดอร์ trips-bk · ตัวนับ SQL > 0 · ทางลูกค้า verify → quoteBookSelfCancel ของ q4 ok", async () => {
    needFix(); const ACT = await tryImport("@/lib/modules/trips/departure-screen-actions"); const f = ACT.mod?.cancelDepartureScreenAction;
    const path = `/app/u/${SLUG_A}/trips/departures`;
    const no = await runAction(f, "none", path, [SLUG_A, { departureId: D("V2"), reason: "ทดสอบตัวเรียก" }]);
    ok(no.ok !== true && (no.code === "FORBIDDEN" || /forbidden|ไม่มีสิทธิ์/i.test(String(no.e ?? ""))), `none: ${fmt(no)}`);
    V(await runAction(f, "oa", path, [SLUG_A, { departureId: D("V2"), reason: "ทดสอบตัวเรียก" }]), "OWNER"); eq((await depRow(D("V2"))).status, "CANCELLED", "dV2");
    ok(has(await pageAt("departures", { dep: D("Q") }), "trips-dep-panel"), "หน้ารอบไม่มี trips-dep-panel");
    ok(has(await drawerAt("oa", B("q1"), NOW), "trips-bk-detail"), "ลิ้นชักไม่มี trips-bk-detail");
    ok(has(await pageAt("bookings", {}), "trips-bk"), "หน้ารายการไม่มี trips-bk");
    const m = await measure(() => call("loadDeparturePanelVM", tc("oa"), { unitId: uA, departureId: D("Q") }, { now: NOW })); ok(m.n > 0 && asRec(m.r)?.ok === true, `ตัวนับ SQL ${m.n}`);
    const sq = await selfQuote(B("q4"), NOW); ok(sq.ok === true, `quoteBookSelfCancel q4: ${fmt(sq)}`); // q4 = จ่ายแล้ว ไม่มีคำขอ (q2 มีคำขอค้างจาก PC-4 ⇒ REFUND_IN_PROGRESS)
  });
  groupLine("PC");

  // ═══════════════ S. ไฟล์/ขอบเขต/โค้ด ═══════════════
  console.log("\n── S: ไฟล์ · ขอบเขต · โค้ด ──");
  const lit = (p: string) => `:(literal)${p}`;
  const sameAsSession = (f: string) => git(["diff", "--name-only", "session/trips", "--", lit(f)]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", lit(f)]).trim() === "";
  const newMigrations = () => {
    const base = new Set(git(["ls-tree", "--name-only", `${BASE_SHA}:prisma/migrations`]).split("\n").filter(Boolean));
    return existsSync(join(ROOT, "prisma/migrations")) ? readdirSync(join(ROOT, "prisma/migrations")).filter((n) => !base.has(n) && existsSync(join(ROOT, "prisma/migrations", n, "migration.sql")) && !fromMainMerge(ROOT, `prisma/migrations/${n}`) && !fromA14Lane(ROOT, `prisma/migrations/${n}/migration.sql`) /* ORACLE-EDIT A1.4a1 รอบ 2 (มติ §13): ไฟล์ของ A1.4a1 ในงบ §5.2 (fromA14Lane · เกินงบ/นอกตาราง ⇒ ยังนับ) */) : []; // ORACLE-EDIT (ผู้คุม 30 พ.ย. · รวม main รอบ 2): โฟลเดอร์ migration ที่ตรงกับ main ที่รวมแล้วไม่ใช่ของใบนี้
  };
  const fnBody = (src: string, name: string): string => {
    const i = src.search(new RegExp(`(async\\s+)?function\\s+${name}\\b`)); if (i < 0) return "";
    const open = src.indexOf("{", src.indexOf(")", i)); if (open < 0) return "";
    let depth = 0; for (let j = open; j < src.length; j++) { const ch = src[j]; if (ch === "{") depth++; else if (ch === "}") { depth--; if (depth === 0) return src.slice(i, j + 1); } }
    return src.slice(i);
  };
  await st("S-1", "[โค้ด] ไฟล์ใหม่ครบ (cancel-departure-core.ts · cancel-departure.ts · cancel-departure-actions.ts · src/components/trips/DepartureCancel*.tsx) · migration *_trips_t16a_departure_cancel มีอยู่ (จำนวนใหม่เทียบ BASE = ℹ️ scope) · facade ส่งออก " + [...FACADE_FNS, ...FACADE_CONSTS].join(" "), async () => {
    const miss = [CORE, SVC, ACTS].filter((f) => !read(f)); ok(miss.length === 0, `ยังไม่มี ${miss.join(", ")}`);
    ok(existsSync(join(ROOT, COMP)) && readdirSync(join(ROOT, COMP)).some((n) => /^DepartureCancel\w*\.tsx$/.test(n)), "ยังไม่มี DepartureCancel*.tsx");
    // ledger/TRIPS-PROCESS-LEAN.md §2 (แยกข้อ): ของจริงที่ใบนี้ต้องมี = โฟลเดอร์ migration ของ T1.6a อยู่ในต้นไม้ตอนนี้ · "ใหม่เทียบ BASE พอดี 1" เป็นข้อมูล
    ok(existsSync(join(ROOT, "prisma/migrations")) && readdirSync(join(ROOT, "prisma/migrations")).some((n) => /_trips_t16a_departure_cancel$/.test(n) && existsSync(join(ROOT, "prisma/migrations", n, "migration.sql"))), "ยังไม่มี migration *_trips_t16a_departure_cancel");
    await scopeInfo("S-1", () => eq(newMigrations().length, 1, `migration ใหม่ (${newMigrations().join(", ")})`));
    const t = needTrips(); const nf = [...FACADE_FNS.filter((n) => typeof t[n] !== "function"), ...FACADE_CONSTS.filter((n) => t[n] === undefined)]; ok(nf.length === 0, `facade ยังไม่มี ${nf.join(" ")}`);
  });
  await st("S-2", "[ฐาน] migration ตรง §3: 3 คอลัมน์ · CHECK cancelKind (3 ค่า) + CHECK รวม (jsonb_typeof array · status CANCELLED) · ดัชนีบางส่วน (tenantId, cancelDecideBy) WHERE cancelKind · ตาราง TripDepartureCancelOutcome: CHECK choice (5 ค่า รวม MOVED) · by (STAFF SYSTEM_DEFAULT) · consent ⇔ MOVED · REFUND ⇒ refundRequestId · UNIQUE (departureId, bookingId) · FK RESTRICT · ทะเบียน scope `TripDepartureCancelOutcome: unit` ใน scope.ts", async () => {
    const m = await migState(); ok(m.ok, `migration missing — ${m.why}`);
    const defs = async (t: string) => (await q<{ d: string }>(`SELECT pg_get_constraintdef(c.oid) AS d FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace WHERE n.nspname = current_schema() AND r.relname = $1`, [t])).map((x) => x.d);
    const dd = await defs("TripDeparture"), od = await defs("TripDepartureCancelOutcome"); const bad: string[] = [];
    if (!dd.some((d) => /cancelKind/.test(d) && ["EXTERNAL", "MIN_NOT_MET", "SHOP_FAULT"].every((k) => d.includes(`'${k}'`)))) bad.push("CHECK cancelKind");
    if (!dd.some((d) => /jsonb_typeof/.test(d) && /cancelOptions/.test(d) && /CANCELLED/.test(d) && /cancelDecideBy/.test(d))) bad.push("CHECK รวม");
    if (!od.some((d) => ["PENDING", "MOVED", "REFUND", "NO_MONEY", "AGENCY_MONEY_HELD"].every((k) => d.includes(`'${k}'`)))) bad.push("CHECK choice");
    if (!od.some((d) => /"by"|\bby\b/.test(d) && d.includes("'STAFF'") && d.includes("'SYSTEM_DEFAULT'"))) bad.push("CHECK by");
    if (!od.some((d) => /consent/.test(d) && /MOVED/.test(d))) bad.push("CHECK consent");
    if (!od.some((d) => /refundRequestId/.test(d) && /REFUND/.test(d))) bad.push("CHECK refund");
    if (od.filter((d) => /^FOREIGN KEY/.test(d) && /ON DELETE RESTRICT/.test(d)).length < 2) bad.push("FK RESTRICT 2 ตัว");
    const idx = (await q<{ d: string }>(`SELECT indexdef AS d FROM pg_indexes WHERE schemaname = current_schema() AND tablename = ANY($1::text[])`, [["TripDeparture", "TripDepartureCancelOutcome"]])).map((x) => x.d);
    if (!idx.some((d) => /UNIQUE/.test(d) && /"departureId", "bookingId"/.test(d))) bad.push("UNIQUE");
    if (!idx.some((d) => /"cancelDecideBy"/.test(d) && /WHERE/.test(d))) bad.push("ดัชนีบางส่วน");
    if (!/TripDepartureCancelOutcome:\s*unit/.test(read("src/lib/core/scope.ts"))) bad.push("ทะเบียน scope");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-3", `ℹ️ scope: [โค้ด] ขอบเขตเทียบ BASE ${BASE_SHA} (ไม่นับไฟล์ที่ตรงกับ session/trips หรือมาจาก main): ไม่แตะไฟล์ต้องห้าม (core นอก scope.ts · staff · payment · webhooks · api · โมดูลอื่น · pricing/costs/reports · ข้อสอบเดิมนอก ORACLE-EDIT ที่คาด) · ไฟล์จำกัดอยู่ในงบ §1 (a1)`, () => scopeInfo("S-3", () => {
    const atBase = (dir: string) => git(["ls-tree", "-r", "--name-only", BASE_SHA, `${dir}/`]).split("\n").filter(Boolean);
    const allowNewTrips = new Set([CORE, SVC, ACTS]);
    const forbidden = [...atBase("src/lib/core").filter((f) => f !== "src/lib/core/scope.ts"), "src/lib/staff", "src/lib/payment", "src/lib/webhooks", "src/app/api", "src/proxy.ts", "next.config.ts",
      ...["pos", "account", "party", "approval", "hotel", "rooms", "booking", "dorm", "queue", "ticket", "agency", "supplier", "hr", "inventory", "chat"].map((m) => `src/lib/modules/${m}`),
      ...atBase("src/lib/modules/trips").filter((f) => !LIMITED_SET.has(f) && !allowNewTrips.has(f)), ...atBase(COMP).filter((f) => !LIMITED_SET.has(f)), ...atBase(APP), ...atBase("src/lib/platform").filter((f) => !LIMITED_SET.has(f)),
      ...atBase("prisma").filter((f) => !LIMITED_SET.has(f) && !f.startsWith("prisma/migrations/")), ...atBase("prisma/migrations"),
      ...atBase("scripts").filter((f) => /^scripts\/(qc-trips-[\w.]+\.mts|probe-trips-[\w.-]+\.mts)$/.test(f) && !DRAFTER_FILES.includes(f)), "scripts/fitness.mts", "scripts/with-gate-lock.sh", "scripts/seed-trips-qc.mts",
      "scripts/trips-fixture.mts", "scripts/iso.sh", "scripts/qc-trips.sh", "scripts/trips-main-merge.mts"];
    const changed = [...new Set([...git(["diff", "--name-only", BASE_SHA, "--", ...forbidden.map(lit)]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...forbidden.filter((p) => !/\.\w+$/.test(p)).map(lit)]).split("\n")].filter(Boolean))];
    const touched = changed.filter((f) => !sameAsSession(f) && !fromMainMerge(ROOT, f) && !w14bAllowed(f) && !fromT18Lane(ROOT, f) && !fromW14b2Lane(ROOT, f) && !fromW15Lane(ROOT, f) && !fromT16a2Lane(ROOT, f) && !fromT19Lane(ROOT, f) && !fromA14Lane(ROOT, f) && !fromT16bLane(ROOT, f)); ok(t18ControlOk(ROOT), "ตัวควบคุม: ตัวช่วย T1.8 ต้องปฏิเสธไฟล์นอกรายการ/เกินงบ"); ok(t16a2ControlOk(ROOT), "ตัวควบคุม: ตัวช่วยเลน T1.6a2 ต้องปฏิเสธไฟล์นอกตาราง/เกินงบ"); ok(t16bControlOk(ROOT), "ตัวควบคุม: ตัวช่วยเลน T1.6b1 ต้องปฏิเสธไฟล์นอกตาราง/เกินงบ"); /* ORACLE-EDIT T1.6b1 รอบ 1 (ข.2) */ // ORACLE-EDIT T1.6a2 (A5): ไฟล์ในงบ [a2] ตรวจที่ MV-1 ไม่ใช่ที่นี่ // ORACLE-EDIT (T1.8a รอบ 4 · รวมเลน): ไฟล์ของใบ T1.8 บนเลน (ในงบ §3 ของ T1.8) ไม่ใช่ของใบนี้ · ORACLE-EDIT W1.4b1: ไฟล์ของ W1.4b1 ตามงบ (w14bAllowed) — คงคู่กัน (T1.8a รอบ 6 รวมเลน)
    ok(touched.length === 0, `แตะไฟล์ต้องห้าม: ${touched.slice(0, 6).join(", ")}`);
    const over: string[] = [];
    for (const [fs, maxDel, maxAdd] of LIMITED) {
      let a = 0, d = 0;
      for (const f of fs) { const line = git(["diff", "--numstat", BASE_SHA, ...(fromT18Lane(ROOT, f) ? ["session/trips"] : []), "--", lit(f)]).trim(); /* ORACLE-EDIT (T1.8a รอบ 4): ไฟล์ที่ T1.8 แตะต่อ ⇒ นับเฉพาะส่วนของ T1.6 (BASE → session/trips) */ if (!line || sameAsSession(f) || fromMainMerge(ROOT, f) || w14bAllowed(f) /* W1.4b: ส่วนที่ต่างจาก session/trips เป็นของ W1.4b1 ตามงบของมัน (คงคู่กับ T1.8 · รอบ 6) */ || fromW14b2Lane(ROOT, f) || fromW15Lane(ROOT, f) || fromT19Lane(ROOT, f) || fromA14Lane(ROOT, f) /* ORACLE-EDIT W1.4b2 รอบ 6: ส่วนที่ต่างจาก session/trips เป็นของ W1.4b2 ในงบ §2 ของมัน */ || fromT16a2Lane(ROOT, f) /* ORACLE-EDIT T1.6a2: ส่วนที่ต่างจาก session/trips เป็นของ a2 ในงบ [a2] (MV-1) */ || fromT16bLane(ROOT, f) /* ORACLE-EDIT T1.6b1 รอบ 1 (ข.2): ส่วนของ b1 ในงบ §8.1 + มติรอบ 3–4 (ตรวจที่ t1.6b S-1) */) continue; const [x, y] = line.split("\t").map(Number); a += x ?? 0; d += y ?? 0; }
      if (d > maxDel || (maxAdd !== null && a > maxAdd)) over.push(`${fs.join("+")} +${a}/−${d} (ได้ +${maxAdd ?? "∞"}/−${maxDel})`);
    }
    ok(over.length === 0, `เกินงบ: ${over.join(" · ")}`);
    const nm = newMigrations(); ok(nm.length <= 1, `migration ใหม่เกิน 1 โฟลเดอร์: ${nm.join(", ")}`);
  }));
  await st("S-4", "[โค้ด] cancel-departure-actions.ts: \"use server\" · ส่งออกเฉพาะ cancelDepartureWithBookingsAction + resolveCancelledBookingAction (async function) · requireUnit · assertCan + ForbiddenError · unitId จาก slug · ไม่รับ/ไม่สร้างเวลา · ไม่ส่ง opts สิทธิ์ให้บริการ (N3 — บริการอ่านสิทธิ์เอง)", () => {
    const raw = read(ACTS), s = stripComments(raw); ok(raw, `ยังไม่มี ${ACTS}`);
    ok(/^\s*["']use server["']/.test(raw), "ไม่มี \"use server\"");
    const exps = [...s.matchAll(/export\s+(async\s+function|function|const|let|class|type|interface|default)\s+(\w+)?/g)].map((m) => `${m[1]} ${m[2]}`).sort();
    eq(exps, ["async function cancelDepartureWithBookingsAction", "async function resolveCancelledBookingAction"], "export");
    ok(/requireUnit\(/.test(s) && /assertCan\(/.test(s) && /ForbiddenError/.test(s), "requireUnit/assertCan/ForbiddenError");
    ok(/unitId:\s*unit\.id/.test(s), "unitId ไม่ได้มาจากหน่วยของ slug");
    ok(!/\bnow\s*[:=]/.test(s) && !/new Date\(/.test(s), "action รับ/สร้างเวลา");
    ok(!/canDecide|canApprove|\bperms?\s*:|permissions\s*:/.test(s), "action ส่งสิทธิ์ให้บริการผ่าน opts (N3 ห้าม)");
  });
  await st("S-5", "[โค้ด] รั้วระดับโค้ดใน refund.ts: requestCore อ่าน cancelKind ของรอบ (DEPARTURE_CANCELLED_USE_RESOLVE) · tripRefundQuote / requoteApproved / decideTripRefund / fileRefundRequestInTx อ่านป้าย DEPARTURE_CANCEL · ตัวคิดคืนเต็มอยู่ใน money-core (fullRefundQuoteFromReceipts) ไม่ใช้ shopCancelRefundBpByReason", () => {
    const r = stripComments(read(MOD + "refund.ts")); const bad: string[] = [];
    if (!/cancelKind/.test(fnBody(r, "requestCore")) || !/DEPARTURE_CANCELLED_USE_RESOLVE/.test(r)) bad.push("requestCore ไม่อ่าน cancelKind");
    for (const f of ["tripRefundQuote", "requoteApproved", "fileRefundRequestInTx"]) if (!/DEPARTURE_CANCEL\b|fullRefund/.test(fnBody(r, f))) bad.push(`${f} ไม่อ่านป้าย`);
    if (!/DEPARTURE_CANCEL_FULL_REFUND/.test(r)) bad.push("decideTripRefund ไม่มีรหัส DEPARTURE_CANCEL_FULL_REFUND");
    const mc = stripComments(read(MOD + "money-core.ts")); const fq = fnBody(mc, "fullRefundQuoteFromReceipts");
    if (!fq) bad.push("money-core ไม่มี fullRefundQuoteFromReceipts"); else if (/shopCancelRefundBpByReason|cancelLadder/.test(fq)) bad.push("fullRefundQuoteFromReceipts อ่านตาราง/T21");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-6", "[โค้ด] ทางเงินที่เดียว: cancel-departure.ts ไม่ INSERT \"TripRefundRequest\"/\"TripMoneyEvent\" เอง · ไม่ import account/pos · ไม่ใช้นาฬิกาฐาน (now() CURRENT_TIMESTAMP) · ทางไม่มีเงิน = ตัวช่วยเดียว settleNoMoneyInTx (ประกาศครั้งเดียว · ถูกเรียก)", () => {
    const s = stripComments(read(SVC)); ok(s, `ยังไม่มี ${SVC}`); const bad: string[] = [];
    if (/INSERT\s+INTO\s+"Trip(RefundRequest|MoneyEvent)"/i.test(s)) bad.push("INSERT คำขอ/เงินเอง");
    if (/from\s+["']@\/lib\/modules\/(account|pos)/.test(s)) bad.push("import account/pos");
    if (/\bnow\(\)|CURRENT_TIMESTAMP|CURRENT_DATE|LOCALTIMESTAMP|clock_timestamp|statement_timestamp/i.test(s)) bad.push("นาฬิกาฐาน");
    if ((s.match(/function\s+settleNoMoneyInTx\b/g) ?? []).length !== 1 || (s.match(/settleNoMoneyInTx\(/g) ?? []).length < 2) bad.push("settleNoMoneyInTx ไม่ใช่ตัวช่วยเดียวที่ถูกเรียก");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-7", "[โค้ด] ลำดับล็อกของ cancelDepartureWithBookings (CC :495): advisory (pg_advisory_xact_lock) ก่อนล็อกรอบ · ล็อกรอบก่อนแตะ TripHold/TripBooking · การจองล็อกเรียง id (ORDER BY \"id\" … FOR UPDATE)", () => {
    const s = stripComments(read(SVC)); const b = fnBody(s, "cancelDepartureWithBookings"); ok(b, "ยังไม่มี cancelDepartureWithBookings ใน cancel-departure.ts");
    const all = s; const ia = all.search(/pg_advisory_xact_lock|advisoryLock|advisory/), idp = all.search(/lockDeparture\(|"TripDeparture"[^`]*FOR UPDATE/), ih = all.search(/"TripHold"/), ib = all.search(/"TripBooking"[^`]*ORDER BY\s+"?id"?[^`]*FOR UPDATE|ORDER BY\s+"id"\s+FOR UPDATE/);
    ok(ia >= 0 && idp > ia, `advisory (${ia}) ต้องมาก่อนล็อกรอบ (${idp})`); ok(ih < 0 || ih > idp, "แตะ TripHold ก่อนล็อกรอบ"); ok(ib > idp, "ไม่มีการล็อกการจองเรียง id หลังล็อกรอบ");
  });
  const S8_EXEMPT = new Set(["depCancel.withdrawEffect"]); // มติ T1.6b รอบ 6
  const s8fill = (x: string) => x.replace(/\{\s*(\w+)\s*\}/g, "24"); // {ตัวแปร} ⇒ ตัวเลข (ตัวแปรพหูพจน์ ICU คงเดิม)
  const S8_PROMISE_TH = /(คืน|โอน)[^{}]*?\d+\s*(วัน|ชั่วโมง|ชม\.)|\d+\s*(วัน|ชั่วโมง|ชม\.)[^{}]*?(คืน|โอน)/;
  const S8_PROMISE_EN = /\b(refund|transfer)[^{}]*?\b\d+\s*(business\s+)?(days?|hours?|hrs?)\b|\b\d+\s*(business\s+)?(days?|hours?|hrs?)\b[^{}]*?\b(refund|transfer)/i;
  await st("S-8", "[โค้ด] ข้อความ th/en ที่เพิ่มเทียบ BASE (+ ORACLE-EDIT T1.6b1 รอบ 3: ตรวจซ้ำหลังแทนค่า {ตัวแปร} · ยกเว้น depCancel.withdrawEffect เท่านั้น · ตัวควบคุม): มีอย่างน้อย 1 คีย์ · คีย์สองภาษาเท่ากัน · ไม่มี \"อัตโนมัติ\"/\"automatic\" · ไม่สัญญาระยะเวลาคืนเงิน · ไม่มีรหัสดิบ · อังกฤษไม่มีอักษรไทย", () => {
    const bth = baseJson("src/messages/th/trips.json"), ben = baseJson("src/messages/en/trips.json");
    // ORACLE-EDIT (ผู้คุม 9 ธ.ค.): ขอบเขต = คีย์ที่ T1.6 (a1 a2 b1 b2) เพิ่มเองเท่านั้น — เดิมตรวจ "ทุกคีย์ใหม่เทียบ BASE" ทำให้คีย์ของใบที่เข้าฐานทีหลัง
    //   (W3.2 channels.embed.langOpt.auto "Automatic" · channels.domains.* "automatic check") แดงข้อนี้ทั้งที่ไม่ใช่ข้อความของ T1.6 · กติกาถ้อยคำทุกข้อคงเดิมสำหรับคีย์ของ T1.6
    //   รายการ prefix หาจาก git ของ commit ใบ T1.6 (939ba6bb6 81df94d51 8cd6a2ce1 4918c9951 7017b9a94 4c23f8fb0 94191eb2f 1f86a52ca d265ec11c d5c6a9563 8517e3bf1 efe5bc8b9 f2b656845):
    //   คีย์ใหม่เทียบ BASE ที่ commit เหล่านี้เพิ่ม = depCancel.* ทั้งหมด + bookings.reason.DEPARTURE_CANCELLED{,_SLIP_ONLY,_USE_RESOLVE} (81df94d51) · ไม่มีข้อยกเว้นรายคีย์ของใบอื่น
    const S8_T16_PREFIXES = ["depCancel.", "bookings.reason.DEPARTURE_CANCELLED"];
    const isT16Key = (k: string) => S8_T16_PREFIXES.some((p) => k.startsWith(p));
    const nthAll = Object.keys(fth).filter((k) => !(k in bth)), nenAll = Object.keys(fen).filter((k) => !(k in ben));
    const nth = nthAll.filter(isT16Key), nen = nenAll.filter(isT16Key); ok(nth.length > 0, "ยังไม่มีข้อความใหม่ของใบ");
    // ตัวควบคุม: คีย์ของ T1.6 ยังถูกตรวจ (จำนวนพอสมควร + คีย์ตัวอย่างที่รู้จักทั้งสามกลุ่ม) · ตัวกรองไม่ทิ้งคีย์ depCancel ที่ใหม่เทียบ BASE
    for (const k of ["depCancel.button", "depCancel.withdrawEffect", "depCancel.payRefUsed", "bookings.reason.DEPARTURE_CANCELLED_USE_RESOLVE"]) ok(nth.includes(k), `ตัวควบคุม: คีย์ของ T1.6 ${k} ไม่ถูกตรวจ`);
    ok(nth.length >= 100 && nthAll.filter((k) => k.startsWith("depCancel.")).every((k) => nth.includes(k)), `ตัวควบคุม: คีย์ T1.6 ที่ตรวจ ${nth.length}`);
    ok(isT16Key("depCancel.zz") && !isT16Key("channels.embed.langOpt.auto") && !isT16Key("bookings.reason.REFERENCE_ALREADY_USED") && !isT16Key("vehiclePlan.error.STALE"), "ตัวควบคุม: ตัวกรอง prefix");
    eq([...nth].sort(), [...nen].sort(), "คีย์ใหม่ th/en"); const bad: string[] = [];
    for (const k of nth) {
      const a = fth[k] ?? "", b = fen[k] ?? "";
      if (/อัตโนมัติ/.test(a) || /automatic/i.test(b)) bad.push(`${k}: อัตโนมัติ`);
      if (/คืน[^{]*\d+\s*(วัน|ชั่วโมง)|\d+\s*(วัน|ชั่วโมง)[^{]*คืน/.test(a) || /refund[^{]*\d+\s*(day|hour)|\d+\s*(day|hour)s?[^{]*refund/i.test(b)) bad.push(`${k}: ระยะเวลาคืนเงิน`);
      for (const c of RAW_CODES) if (a.includes(c) || b.includes(c)) bad.push(`${k}: รหัสดิบ ${c}`);
      if (THAI.test(b)) bad.push(`${k}: อังกฤษมีอักษรไทย`);
      // ORACLE-EDIT T1.6b1 ผู้เขียนข้อสอบรอบ 3 (มติ T1.6b รอบ 6): ตัวเลขใน {ตัวแปร} ต้องไม่หลบข้อนี้ ⇒ ตรวจซ้ำบนข้อความที่แทนค่าแล้ว · ยกเว้นเฉพาะ depCancel.withdrawEffect (บอกว่าระบบ "จะไม่ยื่น" {h} ชม. ไม่ใช่สัญญาเวลาโอน)
      //   ข้อความที่เรนเดอร์จากแถวจริงของการ์ด/ลิ้นชักตรวจใน qc-trips-t1.6b S8R-1
    }
    //   ขอบเขต = คีย์ที่ T1.6b1 เพิ่ม/แก้ (เทียบฐานของ b1 · คีย์ของ a1/a2 คงกติกาเดิม เช่น transferDue "เกิน {days} วัน" = คำเตือนภายในร้าน ไม่ใช่คำสัญญา)
    const b1b = t16bBaseOf(ROOT); const b1j = (f: string): Record<string, string> => { try { return flat(asRec(JSON.parse(git(["show", `${b1b?.sha}:${f}`]))) ?? {}); } catch { return {}; } };
    const b1th = b1j("src/messages/th/trips.json"), b1en = b1j("src/messages/en/trips.json"); if (!b1b || !Object.keys(b1th).length) bad.push("หาฐานของ T1.6b1 ไม่ได้");
    const b1Keys = Object.keys(fth).filter((k) => isT16Key(k) && (fth[k] !== b1th[k] || fen[k] !== b1en[k])); // ORACLE-EDIT (ผู้คุม 9 ธ.ค.): เฉพาะคีย์ของ T1.6 (ชุด prefix เดียวกับข้างบน)
    for (const k of b1Keys) if (!S8_EXEMPT.has(k) && (S8_PROMISE_TH.test(s8fill(String(fth[k] ?? ""))) || S8_PROMISE_EN.test(s8fill(String(fen[k] ?? ""))))) bad.push(`${k}: ระยะเวลาคืน/โอนหลังแทนค่า`);
    // ตัวควบคุม: คีย์สมมติที่สัญญาเวลาผ่านตัวแปร ⇒ จับได้ · withdrawEffect เมื่อไม่ยกเว้น ⇒ จับได้ (ข้อยกเว้นจำเป็นและแคบ) · ข้อยกเว้นมีคีย์เดียว
    if (!S8_PROMISE_TH.test(s8fill("ระบบจะโอนคืนให้ลูกค้าภายใน {d} วัน")) || !S8_PROMISE_EN.test(s8fill("The refund will be transferred within {d} days"))) bad.push("ตัวควบคุม: คำสัญญาผ่านตัวแปรไม่ถูกจับ");
    const wEff = [fth["depCancel.withdrawEffect"], fen["depCancel.withdrawEffect"]];
    if (wEff.every((x) => typeof x === "string") && !(S8_PROMISE_TH.test(s8fill(String(wEff[0]))) && S8_PROMISE_EN.test(s8fill(String(wEff[1]))))) bad.push("ตัวควบคุม: withdrawEffect เมื่อไม่ยกเว้นไม่ถูกจับ");
    if (S8_EXEMPT.size !== 1) bad.push("ข้อยกเว้นเกิน 1 คีย์");
    ok(bad.length === 0, bad.slice(0, 6).join(" · "));
  });
  await st("S-9", "[โค้ด] F3: ผู้กระทำของการอนุมัติให้เองชื่อ trips.departureCancel.autoApprove อยู่ในโค้ดของใบ (refund.ts หรือ cancel-departure.ts) · ไม่ใช้ trips.refund.autoApprove กับคำขอติดป้าย", () => { // ORACLE-EDIT T1.6 รอบ 4
    const src = stripComments(read(MOD + "refund.ts")) + stripComments(read(SVC)); ok(src.includes('"trips.departureCancel.autoApprove"'), "ยังไม่มีผู้กระทำ trips.departureCancel.autoApprove");
  });
  await st("S-10", "[โค้ด] H2: DepartureCancel.tsx กันกดซ้ำแบบ synchronous (useRef) · กุญแจกันซ้ำสร้างครั้งเดียวต่อการเรนเดอร์ของปุ่ม (useState/useRef/useMemo) ไม่ใช่ในตัวจัดการคลิก (ไม่มี set(\"idempotencyKey\", newKey( …)) · กล่องยืนยันมีคำบอกจำนวนไม่ตรง trips-depcancel-mismatch", () => { // ORACLE-EDIT T1.6 รอบ 6
    const c = stripComments(read(`${COMP}/DepartureCancel.tsx`)); ok(c, "ไม่มี DepartureCancel.tsx"); const bad: string[] = [];
    if (!/useRef\(/.test(c)) bad.push("ไม่มี useRef (กันกดซ้ำ)"); if (/set\(\s*["']idempotencyKey["']\s*,\s*newKey\(/.test(c)) bad.push("สร้างกุญแจใหม่ทุกคลิก");
    if (!/use(State|Ref|Memo)\(\s*(\(\)\s*=>\s*)?newKey\(/.test(c)) bad.push("ไม่มีกุญแจต่อการเรนเดอร์"); if (!c.includes('"trips-depcancel-mismatch"')) bad.push("ไม่มี trips-depcancel-mismatch");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-11", "[โค้ด] H3 H6: รหัส DEPARTURE_CANCELLED_SLIP_ONLY · DEPARTURE_CANCELLED · DEPARTURE_CANCELLED_USE_RESOLVE มีข้อความของตัวเองใน bookings.reason (th/en · สามข้อความต่างกัน · ไม่ใช่ข้อความ errors.STATE_CONFLICT) และอยู่ใน REASON_CODES ของ BookingParts · ข้อความใบนี้มี \"ยังไม่มีเงินในระบบ\" และ \"ปิดแบบไม่มีเงิน\" (th) · แม่แบบการ์ดสถานะ a1 ไม่มี \"ย้ายแล้ว\"", () => { // ORACLE-EDIT T1.6 รอบ 6
    const codes = ["DEPARTURE_CANCELLED_SLIP_ONLY", "DEPARTURE_CANCELLED", "DEPARTURE_CANCELLED_USE_RESOLVE"]; const bad: string[] = [];
    for (const [L, d] of [["th", fth], ["en", fen]] as const) { const v = codes.map((k) => d[`bookings.reason.${k}`]); if (v.some((x) => !x) || new Set(v).size !== 3 || v.includes(d["errors.STATE_CONFLICT"])) bad.push(`${L}: ${fmt(v)}`); }
    const bp = read(`${COMP}/BookingParts.tsx`); for (const k of codes) if (!new RegExp(`"${k}"`).test(bp.slice(bp.indexOf("REASON_CODES"), bp.indexOf("];", bp.indexOf("REASON_CODES"))))) bad.push(`REASON_CODES ไม่มี ${k}`);
    const vals = Object.entries(fth).filter(([k]) => k.startsWith("depCancel.")); if (!vals.some(([, v]) => v.includes("ยังไม่มีเงินในระบบ"))) bad.push("ไม่มี \"ยังไม่มีเงินในระบบ\""); if (!vals.some(([, v]) => v.includes("ปิดแบบไม่มีเงิน"))) bad.push("ไม่มี \"ปิดแบบไม่มีเงิน\"");
    // ORACLE-EDIT T1.6a2: ตัดข้อย่อย "แม่แบบ depCancel.status ไม่มี ย้ายแล้ว" — a2 แสดง "ย้ายแล้ว {b}" (§9) · H6 (ไม่แสดงเมื่อ 0) ตรวจที่การเรนเดอร์ PG-8 + MV-24
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("S");

  // ═══════════════ P. ตัวช่วยบริสุทธิ์ ═══════════════
  console.log("\n── P: ตัวช่วยบริสุทธิ์ (cancel-departure-core · money-core) ──");
  await st("P-1", "[บริสุทธิ์] decideByOf(now, days, tz): กรุงเทพ 2 วัน ⇒ 2027-04-17T16:59:59.999Z · 0 วัน ⇒ สิ้นวันนี้ · 00:30 กรุงเทพ (17:30Z วันก่อน) + 2 ⇒ 18 เม.ย. · โตเกียว 2 วัน ⇒ 2027-04-17T14:59:59.999Z · ลอนดอนข้ามวันเปลี่ยนเวลา (26 มี.ค. + 2 = 28 มี.ค. BST) ⇒ 2027-03-28T22:59:59.999Z · เลยวันเดินทางได้ (N7 — ไม่มีอินพุตวันเดินทาง)", () => {
    const f = (n: Date, d: number, tz: string) => isoOf(pure("decideByOf", n, d, tz));
    eq([f(NOW, 2, "Asia/Bangkok"), f(NOW, 0, "Asia/Bangkok"), f(new Date("2027-04-15T17:30:00Z"), 2, "Asia/Bangkok"), f(NOW, 2, "Asia/Tokyo"), f(new Date("2027-03-26T12:00:00Z"), 2, "Europe/London")],
      [DECIDE_BY, "2027-04-15T16:59:59.999Z", "2027-04-18T16:59:59.999Z", "2027-04-17T14:59:59.999Z", "2027-03-28T22:59:59.999Z"], "เส้นตาย");
  });
  await st("P-2", "[บริสุทธิ์] cancelOptionsOf (N9 · มติ 7): ค่าเริ่ม ⇒ [MOVE_DATE, REFUND_100] · [MOVE_DATE] ⇒ [MOVE_DATE, REFUND_100] · [CREDIT, REFUND_100] ⇒ [REFUND_100] · [REFUND_100] ⇒ [REFUND_100] · [CREDIT] ⇒ [REFUND_100]", () => {
    const f = (o: string[]) => pure("cancelOptionsOf", { options: o, autoRefundAfterDays: 2 });
    eq([f(["MOVE_DATE", "REFUND_100"]), f(["MOVE_DATE"]), f(["CREDIT", "REFUND_100"]), f(["REFUND_100"]), f(["CREDIT"])],
      [["MOVE_DATE", "REFUND_100"], ["MOVE_DATE", "REFUND_100"], ["REFUND_100"], ["REFUND_100"], ["REFUND_100"]], "ตัวเลือก");
  });
  await st("P-3", "[บริสุทธิ์] fullRefundSplitOf(ใบรับ) แบ่งตามใบรับจริง (N4): b2 ⇒ 210,000 = nonPt 210,000 + pt 0 · VAT 13,738 · b1 ⇒ 820,000 = 700,000 + 120,000 · VAT 45,794 · b11 สองใบ ⇒ 173,000 = 147,683 + 25,317 · VAT 9,661 · มี REFUNDED ⇒ หักออก · ไม่มีใบรับ ⇒ 0", () => {
    const f = (rs: Rec[]) => { const r = asRec(pure("fullRefundSplitOf", rs)) ?? {}; return [r.refundSatang, r.refundNonPtSatang, r.refundPassThroughSatang, r.refundVatSatang]; };
    const rc = (amount: number, pt: number, vat: number, kind = "RECEIVED"): Rec => ({ kind, amountSatang: amount, passThroughSatang: pt, vatSatang: vat });
    eq([f([rc(DEP_B2, 0, 13_738)]), f([rc(2 * ONE, 2 * PARK, 45_794)]), f([rc(DEP_B11, 18_000, 6_869), rc(SLIP_B11, 7_317, 2_792)]), f([rc(2 * ONE, 2 * PARK, 45_794), rc(100_000, 20_000, 5_234, "REFUNDED")]), f([])],
      [[210_000, 210_000, 0, 13_738], [820_000, 700_000, 120_000, 45_794], [173_000, 147_683, 25_317, 9_661], [720_000, 620_000, 100_000, 40_560], [0, 0, 0, 0]], "แบ่ง");
  });
  await st("P-4", "[บริสุทธิ์] cancelOutcomeOf(row, now, decideBy): PENDING ก่อนเส้นตาย ⇒ overdue false · PENDING หลังเส้นตาย (1 ms) ⇒ true · REFUND/NO_MONEY หลังเส้นตาย ⇒ false · ตรงเส้นตายพอดี ⇒ false (N1: now > decideBy)", () => {
    const f = (choice: string, now: Date) => { const r = asRec(pure("cancelOutcomeOf", { choice }, now, new Date(DECIDE_BY))) ?? {}; return [r.choice, r.overdue]; };
    const end = new Date(DECIDE_BY);
    eq([f("PENDING", NOW), f("PENDING", addMs(end, 1)), f("REFUND", addMs(end, DAY)), f("NO_MONEY", addMs(end, DAY)), f("PENDING", end)],
      [["PENDING", false], ["PENDING", true], ["REFUND", false], ["NO_MONEY", false], ["PENDING", false]], "ผล");
  });
  await st("P-5", "[บริสุทธิ์] ค่าคงที่: CANCEL_KINDS = EXTERNAL MIN_NOT_MET SHOP_FAULT · CANCEL_OUTCOMES = PENDING MOVED REFUND NO_MONEY AGENCY_MONEY_HELD AGENCY_SETTLED (ORACLE-EDIT A1.5a4 รอบ 1 · มติ a4 · migration 20270204000000) · CONSENT_CHANNELS = PHONE LINE EMAIL IN_PERSON AGENT (ตรงกับ CHECK ของ migration)", () => {
    const t = needTrips();
    eq([t.CANCEL_KINDS, t.CANCEL_OUTCOMES, t.CONSENT_CHANNELS], [["EXTERNAL", "MIN_NOT_MET", "SHOP_FAULT"], ["PENDING", "MOVED", "REFUND", "NO_MONEY", "AGENCY_MONEY_HELD", "AGENCY_SETTLED"], ["PHONE", "LINE", "EMAIL", "IN_PERSON", "AGENT"]], "ค่า"); /* ORACLE-EDIT A1.5a4 รอบ 1: เดิม 5 ค่า */
  });
  groupLine("P");

  // ═══════════════ กลุ่มที่ต้องใช้ migration ═══════════════
  const MIG = await migState();
  const GROUP_N: Record<string, number> = { CD: 16, GD: 6, RF: 13, NM: 11, MV: 32, RC: 3, AC: 4, PG: 10, PM: 3 };
  const gated = async (g: string, title: string, body: () => Promise<void>) => {
    console.log(`\n── ${g}: ${title} ──`);
    if (!MIG.ok) { record(`${g}-0`, `[ฐาน] กลุ่ม ${g} (${GROUP_N[g]} ข้อ) ต้องใช้ migration ของ T1.6a1`, "FAIL", `migration missing — ${MIG.why}`); groupLine(g); return; }
    await body(); groupLine(g);
  };
  const cancelSvc = async (tag: string, depId: string, o: { kind?: string; reason?: string; confirm?: number; version?: number; key?: string; now?: Date; unit?: string } = {}) =>
    call("cancelDepartureWithBookings", tc(tag), { unitId: o.unit ?? uA, departureId: depId, expectedVersion: o.version ?? num((await depRow(depId)).version), kind: o.kind ?? "EXTERNAL", reason: o.reason ?? "คลื่นลมแรง ประกาศเตือนภัย",
      confirmBookings: o.confirm ?? 0, idempotencyKey: o.key ?? `cd${hex(6)}` }, { now: o.now ?? NOW });
  const resolveSvc = async (tag: string, b: Bk, choice: string, o: { reason?: string; key?: string; now?: Date; unit?: string; version?: number } = {}) =>
    call("resolveCancelledBooking", tc(tag), { unitId: o.unit ?? b.unit, bookingId: b.id, expectedVersion: o.version ?? num((await bk(b.id)).version), choice, ...(o.reason ? { reason: o.reason } : {}), idempotencyKey: o.key ?? `rs${hex(6)}` }, { now: o.now ?? NOW });
  const outRows = async (depId: string) => q<Rec>(`SELECT * FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 ORDER BY "bookingId"`, [depId]);
  const outOf = async (b: Bk): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [b.id]))[0] ?? {};
  const openReqs = async (bids: string[]) => q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE "bookingId" = ANY($1::text[]) AND status = ANY($2::text[])`, [bids, OPEN_REQ]);
  const flaggedOf = async (b: Bk): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE "bookingId" = $1 AND computed->>'path' = 'DEPARTURE_CANCEL' ORDER BY "createdAt" DESC, id DESC LIMIT 1`, [b.id]))[0] ?? {};
  const piiOf = (bs: Bk[]) => bs.flatMap((b) => [b.phone, `ลูกค้าทดสอบ`]);
  /** รอบเล็กสำหรับข้อแยก: จ่ายเต็ม 1 + ยังไม่จ่าย 1 (จอง ณ NOW0) */
  let miniN = 0;
  const mkMini = async (tag: string, o: { minPax?: number; unpaid?: boolean; paid?: boolean; date?: string } = {}): Promise<{ dep: string; paid?: Bk; unpaid?: Bk }> => {
    miniN++; const date = o.date ?? `2027-05-${String(1 + (miniN % 28)).padStart(2, "0")}`; await mkDep(tag, date, { minPax: o.minPax ?? null, hm: `${String(6 + (miniN % 12)).padStart(2, "0")}:00` });
    const out: { dep: string; paid?: Bk; unpaid?: Bk } = { dep: D(tag) };
    if (o.paid !== false) { out.paid = await mkBk(`${tag}p`, tag); await payOk(out.paid, ONE); }
    if (o.unpaid !== false) out.unpaid = await mkBk(`${tag}u`, tag);
    return out;
  };
  // ORACLE-EDIT T1.6 รอบ 4 (F1 F2): รอบเล็กบนเส้นเวลาจริง — action ใช้นาฬิกาจริง ⇒ จองย้อน 20 วัน · ยกเลิกด้วยนาฬิกาฉีด 1 วันก่อนตอนนี้ ⇒ ใบรับที่ action บันทึกอยู่หลังแถวผลจริง
  const ymdBkk = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const mkRealMini = async (tag: string, keys: { k: string; pay: "full" | "deposit" | "none" }[]): Promise<Record<string, Bk>> => {
    const real = Date.now(); miniN++; await mkDep(tag, ymdBkk(new Date(real + 40 * DAY)), { hm: `${String(6 + (miniN % 12)).padStart(2, "0")}:30` }); const out: Record<string, Bk> = {};
    for (const x of keys) { const b = await mkBk(`${tag}${x.k}`, tag, { now: new Date(real - 20 * DAY) }); if (x.pay !== "none") await payOk(b, x.pay === "full" ? ONE : num((await dues(b.id))[0]?.amountSatang), new Date(real - 20 * DAY + 60_000)); out[x.k] = b; }
    V(await cancelSvc("oa", D(tag), { confirm: keys.length, now: new Date(real - DAY) }), `ยกเลิก ${tag}`); return out;
  };
  const MACT = await tryImport("@/lib/modules/trips/money-actions");
  const actPay = (tag: string, b: Bk, amount: number, tender: string, key?: string, reference: string | null = `QCREF${hex(4)}`) => runAction(MACT.mod?.recordTripPaymentAction, tag, `/app/u/${SLUG_A}/trips/bookings`, [SLUG_A, { bookingId: b.id, amountSatang: amount, tender, idempotencyKey: key ?? `ap${hex(6)}`, ...(reference === null ? {} : { reference }) }]); // ORACLE-EDIT T1.6 รอบ 5 (F1: reference)
  const actDecide = (tag: string, requestId: unknown, delta?: number) => runAction(MACT.mod?.decideTripRefundAction, tag, `/app/u/${SLUG_A}/trips/bookings`, [SLUG_A, { requestId, decision: "APPROVE", ...(delta !== undefined ? { manualDeltaSatang: delta, manualReason: "ปรับยอดทดสอบ" } : {}), idempotencyKey: `ad${hex(6)}` }]);
  const openMarked = async (b: Bk) => q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE "bookingId" = $1 AND status = ANY($2::text[]) AND computed->>'path' = 'DEPARTURE_CANCEL' ORDER BY "createdAt" DESC, id DESC`, [b.id, OPEN_REQ]);
  const choiceAudits = async (b: Bk) => (await audits("trips.booking.cancel_choice")).filter((a) => a.targetId === b.id || JSON.stringify(a.after ?? {}).includes(b.id));
  const choiceMade = async (b: Bk) => (await outbox("trips.booking.cancel_choice_made")).filter((e) => asRec(e.payload)?.bookingId === b.id);
  // ORACLE-EDIT T1.6 รอบ 6 (H1 H2): อ่านช่องของ <form> ที่เรนเดอร์จริง (input ซ่อน/ช่อง + select ที่เลือก) ⇒ ส่งให้ action จริงตามที่จอส่ง
  const inputsOf = (frag: string): Record<string, string> => { const o: Record<string, string> = {}; for (const m of frag.matchAll(/<input\b[^>]*>/g)) { const n = /\sname="([^"]*)"/.exec(m[0])?.[1]; if (n) o[n] = decode(/\svalue="([^"]*)"/.exec(m[0])?.[1] ?? ""); }
    for (const m of frag.matchAll(/<select\b[^>]*\sname="([^"]*)"[^>]*>([\s\S]*?)<\/select>/g)) { const body = m[2] ?? ""; const sel = /<option\b[^>]*\sselected[^>]*\svalue="([^"]*)"/.exec(body) ?? /<option\b[^>]*\svalue="([^"]*)"[^>]*\sselected/.exec(body) ?? /<option\b[^>]*\svalue="([^"]*)"/.exec(body); o[m[1] ?? ""] = decode(sel?.[1] ?? ""); } return o; };
  const actOf = (name: string, tag: string, input: Rec) => runAction(MACT.mod?.[name], tag, `/app/u/${SLUG_A}/trips/bookings`, [SLUG_A, input]);
  /** การจองที่มีคำขอติดป้าย QUOTED (ใบรับหลังยกเลิก · F1) บนเส้นเวลาจริง */
  const mkQuotedMarked = async (tag: string): Promise<{ b: Bk; c: Bk; u: Bk }> => {
    const M = await mkRealMini(tag, [{ k: "b", pay: "deposit" }, { k: "c", pay: "full" }, { k: "u", pay: "none" }]); const b = M.b as Bk, c = M.c as Bk, u = M.u as Bk;
    V(await resolveSvc("oa", c, "REFUND", { now: new Date(Date.now() - 12 * HOUR) }), `REFUND ${tag}c`); V(await actPay("pay", b, 50_000, "PROMPTPAY"), `สลิป ${tag}b`);
    V(await resolveSvc("oa", b, "REFUND", { now: new Date() }), `REFUND ${tag}b`); return { b, c, u };
  };
  let cancelledC = false;
  const needC = () => { needFix(); ok(cancelledC, "dC ยังไม่ถูกยกเลิกด้วยทางใหม่ (CD-2 ไม่ผ่าน)"); };
  const CANCEL_KEY = `cdC${hex(6)}`;

  // ═══════════════ CD. ยกเลิกรอบที่มีคน ═══════════════
  await gated("CD", "ยกเลิกรอบที่มีคน (ใบ §5.1 · C11)", async () => {
    await st("CD-1", "[บริการ] ปฏิเสธไม่เขียน (ก่อนยกเลิกจริง): confirmBookings 8 ⇒ STATE_CONFLICT BOOKINGS_CHANGED · expectedVersion เก่า ⇒ STATE_CONFLICT · kind นอกชุด / เหตุผล < 3 ⇒ VALIDATION · dS เริ่มแล้ว ⇒ DEPARTURE_STARTED · รอบหน่วยอื่น/ร้านอื่น ⇒ NOT_FOUND · ทุกกรณีรอบ/การจอง/คำขอไม่เปลี่ยน · ไม่มีแถวผล", async () => {
      needFix(); const d0 = await depRow(D("C")); const v = num(d0.version);
      codeR(await cancelSvc("oa", D("C"), { confirm: 8, version: v }), "STATE_CONFLICT", "จำนวนไม่ตรง", "BOOKINGS_CHANGED");
      codeR(await cancelSvc("oa", D("C"), { confirm: 9, version: v - 1 }), "STATE_CONFLICT", "version เก่า");
      codeR(await cancelSvc("oa", D("C"), { confirm: 9, version: v, kind: "CUSTOMER" }), "VALIDATION", "kind");
      codeR(await cancelSvc("oa", D("C"), { confirm: 9, version: v, reason: "ab" }), "VALIDATION", "เหตุผลสั้น");
      codeR(await cancelSvc("oa", D("S"), { confirm: 1 }), "DEPARTURE_STARTED", "dS");
      codeR(await cancelSvc("oa", D("X"), { confirm: 1 }), "NOT_FOUND", "รอบหน่วยอื่นผ่านหน่วย a");
      codeR(await cancelSvc("oa", D("B"), { confirm: 1, unit: uB, version: num((await depRow(D("B"))).version) }), "NOT_FOUND", "รอบร้าน B");
      const d1 = await depRow(D("C"));
      eq([d1.status, d1.version, d1.sold, d1.held, (await outRows(D("C"))).length, (await reqRow(REQ.b7old ?? "")).status, (await reqRow(REQ.b8old ?? "")).status], [d0.status, d0.version, d0.sold, d0.held, 0, "QUOTED", "APPROVED"], "ไม่เขียน");
    });
    await st("CD-2", "[บริการ] OWNER ยกเลิก dC kind EXTERNAL confirmBookings 9 ⇒ ok · รอบ CANCELLED · cancelKind EXTERNAL · cancelDecideBy = 2027-04-17T16:59:59.999Z · cancelOptions [MOVE_DATE, REFUND_100] (T22 ค่าเริ่ม) · version +1 · cancelReason/cancelledAt ตามทางเดิม", async () => {
      needFix(); const v = num((await depRow(D("C"))).version);
      V(await cancelSvc("oa", D("C"), { confirm: 9, version: v, key: CANCEL_KEY }), "ยกเลิก dC"); cancelledC = true;
      const d = await depRow(D("C"));
      eq([d.status, d.cancelKind, isoOf(d.cancelDecideBy), d.cancelOptions, num(d.version), d.cancelReason, isoOf(d.cancelledAt)], ["CANCELLED", "EXTERNAL", DECIDE_BY, ["MOVE_DATE", "REFUND_100"], v + 1, "คลื่นลมแรง ประกาศเตือนภัย", NOW.toISOString()], "รอบ");
    });
    await st("CD-3", "[ฐาน] แถวผล 9 แถว (C11 — มีเงินหรือไม่ก็ตาม): b1 b2 b3 b6 b7 b8 b9 b11 PENDING · b4 (เอเจนซี่ ยอด 0) AGENCY_MONEY_HELD [ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม) — เดิม b4 PENDING] · tenant/unit ถูก · at = NOW · consent null · refundRequestId null · ไม่มีแถวของ b10 h1 p1", async () => {
      needC(); const rows = await outRows(D("C"));
      eq(rows.map((r) => r.bookingId).sort(), PENDING_KEYS.map((k) => B(k).id).sort(), "การจองในตาราง");
      const bad = rows.filter((r) => r.choice !== (r.bookingId === B("b4").id ? "AGENCY_MONEY_HELD" : "PENDING") /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม) */ || r.tenantId !== tA || r.unitId !== uA || isoOf(r.at) !== NOW.toISOString() || r.consent !== null || r.refundRequestId !== null);
      ok(bad.length === 0, `แถวผิด: ${fmt(bad.map((r) => [r.choice, isoOf(r.at), r.consent, r.refundRequestId]))}`);
    });
    await st("CD-4", "[บริการ] N10: คำขอเปิดของ b7 (CUSTOMER QUOTED) และ b8 (EXTERNAL APPROVED) ⇒ WITHDRAWN · audit trips.refund.withdraw ผู้กระทำ SYSTEM 2 แถว · ไม่มีคำขอเปิดของการจองใน dC เหลือ · แถวผลของ b7 b8 PENDING", async () => {
      needC(); eq([(await reqRow(REQ.b7old ?? "")).status, (await reqRow(REQ.b8old ?? "")).status], ["WITHDRAWN", "WITHDRAWN"], "ถอน");
      const au = (await audits("trips.refund.withdraw")).filter((a) => [REQ.b7old, REQ.b8old].includes(String(a.targetId)));
      eq([au.length, au.every((a) => a.actorType === "SYSTEM")], [2, true], `audit ${fmt(au.map((a) => a.actorType))}`);
      eq((await openReqs(PENDING_KEYS.map((k) => B(k).id))).length, 0, "คำขอเปิดเหลือ");
      eq([(await outOf(B("b7"))).choice, (await outOf(B("b8"))).choice], ["PENDING", "PENDING"], "แถวผล");
    });
    await st("CD-5", "[บริการ] ปล่อยทันที (C11): h1 (HOLD) และ p1 (PENDING) ⇒ CANCELLED · ถือที่ RELEASED · held = reserved = 0 · รายการรอ w1 ปิด (ไม่ WAITING/OFFERED) · releaseUsesTx ปิด TripResourceUse ของ dC (N14) · ค่าคงที่ที่นั่ง", async () => {
      needC(); const bad: string[] = [];
      for (const k of ["h1", "p1"]) if ((await bk(B(k).id)).status !== "CANCELLED") bad.push(`${k} ${(await bk(B(k).id)).status}`);
      const hs = await q<Rec>(`SELECT status FROM "TripHold" WHERE "departureId" = $1`, [D("C")]); if (hs.some((h) => h.status === "ACTIVE")) bad.push(`ถือที่ ${fmt(hs)}`);
      const d = await depRow(D("C")); if (num(d.held) !== 0 || num(d.reserved) !== 0) bad.push(`held ${d.held} reserved ${d.reserved}`);
      const w = (await q<Rec>(`SELECT status FROM "TripWaitlist" WHERE id = $1`, [RU.w1]))[0]?.status; if (w === "WAITING" || w === "OFFERED") bad.push(`รายการรอ ${w}`);
      if ((await q<Rec>(`SELECT active FROM "TripResourceUse" WHERE id = $1`, [RU.C]))[0]?.active !== false) bad.push("ทรัพยากรยัง active");
      ok(bad.length === 0, bad.join(" · ")); await seatInv(D("C"), "dC");
    });
    await st("CD-6", "[บริการ] C11 การจองยืนยันแล้วที่ไม่มีเงิน (b3 · b4 เอเจนซี่) คงอยู่: สถานะ CONFIRMED · ที่นั่งยังนับ (sold dC = 12) · งวดไม่ถูกยกเลิก · ไม่มี trips.booking.cancelled ของสองใบ · การจองที่มีเงินสถานะเดิม", async () => {
      needC(); eq([(await bk(B("b3").id)).status, (await bk(B("b4").id)).status, num((await depRow(D("C"))).sold)], ["CONFIRMED", "CONFIRMED", 12], "สถานะ/ที่นั่ง");
      const ds = [...(await dues(B("b3").id)), ...(await dues(B("b4").id))]; ok(ds.length > 0 && ds.every((x) => x.status !== "CANCELLED"), `งวด ${fmt(ds.map((x) => x.status))}`);
      eq((await outbox("trips.booking.cancelled")).filter((e) => [B("b3").id, B("b4").id].includes(String(asRec(e.payload)?.bookingId))).length, 0, "อีเวนต์ยกเลิก");
      eq(await Promise.all(["b1", "b2", "b6", "b9", "b11"].map(async (k) => (await bk(B(k).id)).status)), ["PAID", "PART_PAID", "PAID", "PAID", "PART_PAID"], "การจองที่มีเงิน");
    });
    await st("CD-7", "[บริการ] อีเวนต์: trips.departure.cancelled ของ dC 1 แถว (kind EXTERNAL · decideBy · affected 9 · noMoney 2 · agencyHeld 1 [ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม) — เดิม 0]) · trips.booking.cancel_choice_offered 9 แถว คีย์ไม่ซ้ำ · decideBy = cancelDecideBy ของรอบ (ORACLE-EDIT T1.6b1 ข.1 · ใบ b §7 [b1] แทน N1 เดิม «ไม่มี decideBy») · recipient CUSTOMER ทุกใบยกเว้น b4 = AGENT + agentAccountId · options [MOVE_DATE, REFUND_100] · ไม่มีชื่อ/เบอร์ใน payload", async () => {
      needC(); const dc = (await outbox("trips.departure.cancelled")).filter((e) => asRec(e.payload)?.id === D("C") || asRec(e.payload)?.departureId === D("C"));
      ok(dc.length === 1, `departure.cancelled ${dc.length}`); const p = asRec(dc[0]?.payload) ?? {};
      eq([p.kind, isoOf(p.decideBy), p.affected, p.noMoney, p.agencyHeld], ["EXTERNAL", DECIDE_BY, 9, 2, 1] /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): agencyHeld 0 → 1 (b4) */, "payload รอบ");
      const of = (await outbox("trips.booking.cancel_choice_offered")).filter((e) => asRec(e.payload)?.departureId === D("C"));
      eq([of.length, new Set(of.map((e) => e.idempotencyKey)).size], [9, 9], "offered");
      const bad: string[] = [];
      for (const e of of) {
        const x = asRec(e.payload) ?? {}; const isB4 = x.bookingId === B("b4").id;
        if (isoOf(x.decideBy) !== DECIDE_BY) bad.push(`decideBy ${fmt(x.decideBy)} ≠ ${DECIDE_BY}`); /* ORACLE-EDIT T1.6b1 รอบ 1 (ข.1 · มติรอบ 2 A8): offered ต้องมีเส้นตายตัวเดียวกับรอบ */ if (x.recipient !== (isB4 ? "AGENT" : "CUSTOMER")) bad.push(`recipient ${x.recipient}`); if (isB4 && !x.agentAccountId) bad.push("b4 ไม่มี agentAccountId");
        if (!isDeepStrictEqual(x.options, ["MOVE_DATE", "REFUND_100"])) bad.push(`options ${fmt(x.options)}`);
      }
      const all = JSON.stringify([...dc, ...of].map((e) => e.payload)); for (const s of piiOf(PENDING_KEYS.map(B))) if (all.includes(s)) bad.push(`ข้อมูลบุคคล ${s}`);
      ok(bad.length === 0, [...new Set(bad)].join(" · "));
    });
    await st("CD-8", "[บริการ] audit trips.departure.cancel ของ dC: after มี CANCELLED · EXTERNAL · decideBy · จำนวนแถวผล 9 · Σ เงินที่ถือ 2,758,000 · before มีสถานะเดิม · ไม่มีชื่อ/เบอร์", async () => {
      needC(); const au = (await audits("trips.departure.cancel")).filter((a) => a.targetId === D("C")); ok(au.length === 1, `audit ${au.length}`);
      const after = JSON.stringify(au[0]?.after ?? {}), before = JSON.stringify(au[0]?.before ?? {}); const bad: string[] = [];
      for (const s of ["CANCELLED", "EXTERNAL", DECIDE_BY.slice(0, 16), String(HELD_AT_CANCEL)]) if (!after.includes(s)) bad.push(`after ไม่มี ${s}`);
      if (!/\b9\b/.test(after)) bad.push("after ไม่มีจำนวน 9"); if (!before.includes("OPEN")) bad.push(`before ${before.slice(0, 60)}`);
      for (const s of piiOf(PENDING_KEYS.map(B))) if (after.includes(s) || before.includes(s)) bad.push(`ข้อมูลบุคคล ${s}`);
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("CD-9", "[บริการ] กันซ้ำ: คีย์เดิม เนื้อหาเดิม ⇒ ok + replayed (ไม่มีแถว/อีเวนต์เพิ่ม) · คีย์เดิม เนื้อหาต่าง (kind SHOP_FAULT) ⇒ IDEMPOTENCY_CONFLICT · คีย์ใหม่บนรอบที่ยกเลิกแล้ว ⇒ FORBIDDEN_TRANSITION", async () => {
      needC(); const n0 = (await outRows(D("C"))).length, e0 = (await outbox("trips.booking.cancel_choice_offered")).length;
      const r = await cancelSvc("oa", D("C"), { confirm: 9, version: num((await depRow(D("C"))).version) - 1, key: CANCEL_KEY }); ok(r.ok === true && replayedOf(r), `ซ้ำ: ${fmt(r)}`);
      codeR(await cancelSvc("oa", D("C"), { confirm: 9, version: num((await depRow(D("C"))).version) - 1, key: CANCEL_KEY, kind: "SHOP_FAULT" }), "IDEMPOTENCY_CONFLICT", "เนื้อหาต่าง");
      codeR(await cancelSvc("oa", D("C"), { confirm: 9 }), "FORBIDDEN_TRANSITION", "ยกเลิกซ้ำ");
      eq([(await outRows(D("C"))).length, (await outbox("trips.booking.cancel_choice_offered")).length, (await depRow(D("C"))).cancelKind], [n0, e0, "EXTERNAL"], "ไม่เพิ่ม");
    });
    await st("CD-10", "[บริการ] b10 (ยกเลิกก่อนร้านยกเลิกรอบ) ไม่ถูกแตะ: CANCELLED · RETAINED = จ่าย − คืน เดิม · ไม่มีแถวผล · ไม่มีอีเวนต์ offered", async () => {
      needC(); const b = await bk(B("b10").id); const ret = (await evs(B("b10").id, "RETAINED")).reduce((s, x) => s + num(x.amountSatang), 0);
      eq([b.status, ret, num(b.paidSatang) - num(b.refundedSatang) === ret, (await q(`SELECT 1 FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1`, [B("b10").id])).length,
        (await outbox("trips.booking.cancel_choice_offered")).filter((e) => asRec(e.payload)?.bookingId === B("b10").id).length], ["CANCELLED", ret, true, 0, 0], "b10");
    });
    await st("CD-11", "[บริการ] race (ไม่มี deadlock · ไม่มี THROW/40P01 ถึงผู้เรียก · รอบละ 1 จ่ายแล้ว + 1 ยังไม่จ่าย): ยกเลิก ∥ ยกเลิก ×10 ⇒ สำเร็จ 1 · ยกเลิก ∥ requestTripRefund CUSTOMER ×5 ⇒ คำขอชนะ = ถูกถอน / ยกเลิกชนะ = DEPARTURE_CANCELLED_USE_RESOLVE · ไม่มีคำขอเปิดค้าง · ยกเลิก ∥ จองใหม่ (ถือที่) ×5 ⇒ ไม่มีถือที่ ACTIVE ค้าง · ยกเลิก ∥ รับเงินการจองที่ยังไม่จ่าย ×5 ⇒ ค่าคงที่เงิน/ที่นั่งถูก · แถวผล 2 ทุกรอบ", async () => {
      needFix(); const bad: string[] = []; const throwish = (r: Rec) => r.ok === "THROW" || /40P01|deadlock/i.test(fmt(r));
      for (let i = 0; i < 25; i++) {
        const kind = i < 10 ? "cc" : i < 15 ? "rq" : i < 20 ? "hold" : "pay";
        const m = await mkMini(`R${i}`, { date: `2027-06-${String(1 + i).padStart(2, "0")}` }); const P0 = m.paid as Bk, U0 = m.unpaid as Bk; const v = num((await depRow(m.dep)).version);
        const c1 = cancelSvc("oa", m.dep, { confirm: 2, version: v });
        const other: Promise<Rec> = kind === "cc" ? cancelSvc("oa", m.dep, { confirm: 2, version: v }) : kind === "rq" ? reqRefund(P0) : kind === "pay" ? pay(U0, ONE, { now: NOW })
          : (async () => { const ctx = staff(); const lines = [lineOf(m.dep, "PR", 1)]; const qv = asRec((await call("quoteTrips", ctx, { lines }, {})).value) ?? {};
            return call("bookTripsNow", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `rh${hex(6)}`, booker: { name: "ลูกค้าแข่ง", phone: `08${String(20_000_000 + i).slice(-8)}` }, pay: { method: "PAY_NOW" } }, {}); })();
        const [a, b] = await Promise.all([c1, other]);
        if (throwish(a) || throwish(b)) { bad.push(`${kind}#${i} THROW ${fmt(a).slice(0, 60)} ${fmt(b).slice(0, 60)}`); continue; }
        if (kind === "cc" && [a, b].filter((x) => x.ok === true).length !== 1) bad.push(`cc#${i} สำเร็จ ${[a, b].filter((x) => x.ok === true).length}`);
        if (kind !== "cc" && a.ok !== true) bad.push(`${kind}#${i} ยกเลิกไม่สำเร็จ ${fmt(a).slice(0, 80)}`);
        if (kind === "rq" && b.ok !== true && !tags(b).includes("DEPARTURE_CANCELLED_USE_RESOLVE")) bad.push(`rq#${i} ${fmt(b).slice(0, 80)}`);
        if ((await openReqs([P0.id, U0.id])).length) bad.push(`${kind}#${i} คำขอเปิดค้าง`);
        if ((await q(`SELECT 1 FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [m.dep])).length) bad.push(`${kind}#${i} ถือที่ค้าง`);
        if ((await outRows(m.dep)).length !== 2) bad.push(`${kind}#${i} แถวผล ${(await outRows(m.dep)).length}`);
        for (const x of [P0, U0]) { const mi = await moneyInv(x.id); if (mi.length) bad.push(`${kind}#${i} ${x.key} ${mi.join(",")}`); }
        try { await seatInv(m.dep, `${kind}#${i}`); } catch (e) { bad.push(errMsg(e)); }
      }
      ok(bad.length === 0, bad.slice(0, 6).join(" · "));
    });
    await st("CD-12", "[บริการ] decideBelowMin CANCEL บนรอบต่ำกว่าขั้นต่ำที่มีคน (dM · input เพิ่ม confirmBookings expectedVersion idempotencyKey · มติรอบ 2) ⇒ ทางใหม่ kind MIN_NOT_MET · แถวผล 1 · รอบต่ำกว่าขั้นต่ำที่ว่าง (dM0) ⇒ ทางเดิม (CANCELLED · cancelKind null)", async () => {
      needFix(); const v = num((await depRow(D("M"))).version);
      V(await call("decideBelowMin", tc("oa"), { unitId: uA, departureId: D("M"), decision: "CANCEL", reason: "คนไม่ครบขั้นต่ำ", confirmBookings: 1, expectedVersion: v, idempotencyKey: `bm${hex(6)}` }, { now: NOW }), "dM");
      const d = await depRow(D("M")); eq([d.status, d.cancelKind, (await outRows(D("M"))).map((r) => [r.bookingId, r.choice])], ["CANCELLED", "MIN_NOT_MET", [[B("m1").id, "PENDING"]]], "dM");
      V(await call("decideBelowMin", tc("oa"), { unitId: uA, departureId: D("M0"), decision: "CANCEL", reason: "คนไม่ครบขั้นต่ำ" }, { now: NOW }), "dM0 ว่าง");
      const d0 = await depRow(D("M0")); eq([d0.status, d0.cancelKind, d0.cancelDecideBy, d0.cancelOptions], ["CANCELLED", null, null, null], "dM0 ทางเดิม");
    });
    await st("CD-13", "[บริการ] N11 เอเจนซี่มีเงิน (b12 บน dA · แถวตรง collectMode AGENT paid 100,000): ยกเลิก dA ⇒ แถวผล AGENCY_MONEY_HELD · อีเวนต์ offered recipient AGENT · resolve REFUND / NO_MONEY ⇒ FORBIDDEN AGENCY_NOT_ENABLED · paid คงเดิม · ไม่มีคำขอ", async () => {
      needFix(); V(await cancelSvc("oa", D("A"), { confirm: 1 }), "ยกเลิก dA"); const b = B("b12");
      eq((await outOf(b)).choice, "AGENCY_MONEY_HELD", "แถวผล");
      const of = (await outbox("trips.booking.cancel_choice_offered")).filter((e) => asRec(e.payload)?.bookingId === b.id); eq(of.map((e) => asRec(e.payload)?.recipient), ["AGENT"], "offered");
      codeR(await resolveSvc("oa", b, "REFUND", { reason: "เอเจนซี่ขอคืน" }), "FORBIDDEN", "REFUND", "AGENCY_NOT_ENABLED");
      codeR(await resolveSvc("oa", b, "NO_MONEY", { reason: "เอเจนซี่ขอปิด" }), "FORBIDDEN", "NO_MONEY", "AGENCY_NOT_ENABLED");
      eq([num((await bk(b.id)).paidSatang), (await reqs(b.id)).length, (await outOf(b)).choice], [100_000, 0, "AGENCY_MONEY_HELD"], "ไม่มีเงินหาย");
    });
    // ORACLE-EDIT T1.6 รอบ 4 (รายการขาดของผู้ตรวจเงิน)
    await st("CD-14", "[บริการ] race ยกเลิก ∥ executeTripRefund ของคำขอลูกค้าที่อนุมัติไว้ก่อน (ขั้น 50% · 16–20 วันก่อนเดินทาง) ×5: สำเร็จฝ่ายเดียว — ยกเลิกชนะ ⇒ คำขอ WITHDRAWN · ไม่มี REFUNDED · แถวผล PENDING (ไม่มี DONE ตามขั้นหลังยกเลิก) · โอนคืนชนะ ⇒ DONE · การจอง CANCELLED · ยกเลิกได้ BOOKINGS_CHANGED/STATE_CONFLICT · ไม่มี THROW/40P01", async () => {
      needFix(); const bad: string[] = [];
      for (let i = 0; i < 5; i++) {
        const m = await mkMini(`EX${i}`, { unpaid: false, date: `2027-05-0${1 + i}` }); const P0 = m.paid as Bk;
        const rr = V(await reqRefund(P0), `คำขอลูกค้า EX${i}`); V(await decide(P0, rr.requestId), "อนุมัติ"); const v = num((await depRow(m.dep)).version);
        const [c, x] = await Promise.all([cancelSvc("oa", m.dep, { confirm: 1, version: v }), execute(P0, rr.requestId)]);
        if (c.ok === "THROW" || x.ok === "THROW" || /40P01|deadlock/i.test(fmt([c, x]))) { bad.push(`#${i} THROW`); continue; }
        const st0 = String((await reqRow(String(rr.requestId))).status), rf = (await evs(P0.id, "REFUNDED")).length;
        if (c.ok === true && x.ok === true) bad.push(`#${i} สำเร็จทั้งคู่ (คำขอ ${st0} REFUNDED ${rf})`);
        else if (c.ok === true) { if (st0 !== "WITHDRAWN" || rf !== 0 || (await outOf(P0)).choice !== "PENDING") bad.push(`#${i} ยกเลิกชนะแต่ ${st0}/${rf}`); }
        else if (x.ok === true) { if (st0 !== "DONE" || (await bk(P0.id)).status !== "CANCELLED" || !["BOOKINGS_CHANGED", "STATE_CONFLICT"].some((t) => tags(c).includes(t))) bad.push(`#${i} โอนชนะแต่ ${fmt(c).slice(0, 80)}`); }
        else bad.push(`#${i} ไม่สำเร็จทั้งคู่ ${fmt([c, x]).slice(0, 120)}`);
        if ((await openReqs([P0.id])).length) bad.push(`#${i} คำขอเปิดค้าง`); const mi = await moneyInv(P0.id); if (mi.length) bad.push(`#${i} ${mi.join(",")}`);
      }
      ok(bad.length === 0, bad.slice(0, 5).join(" · "));
    });
    await st("CD-15", "[บริการ] รอบต่ำกว่าขั้นต่ำที่มีแต่ถือที่ (HOLD 1 ใบ · ไม่มีการจองยืนยัน) ผ่าน decideBelowMin: st (ไม่มี refund.approve) ⇒ FORBIDDEN (หนี้ที่รับ) · OWNER + confirmBookings 0 ⇒ ทางใหม่ MIN_NOT_MET · ถือที่ปล่อย · การจอง HOLD ⇒ CANCELLED · held 0 · ไม่มีแถวผล", async () => {
      needFix(); miniN++; await mkDep("HO", "2027-05-12", { minPax: 8, hm: "14:00" }); const h = await mkBk("HOh", "HO", { pay: "PAY_NOW", now: addMs(NOW, -5 * 60_000) });
      await pool.query(`UPDATE "TripHold" SET "expiresAt" = $2 WHERE "bookingId" = $1 AND status = 'ACTIVE'`, [h.id, addMs(NOW, DAY)]); // แถวตรง: ถือที่ไม่หมดเวลา
      const inp = async () => ({ unitId: uA, departureId: D("HO"), decision: "CANCEL", reason: "คนไม่ครบขั้นต่ำ", confirmBookings: 0, expectedVersion: num((await depRow(D("HO"))).version), idempotencyKey: `ho${hex(6)}` });
      codeR(await call("decideBelowMin", tc("st"), await inp(), { now: NOW }), "FORBIDDEN", "st"); eq((await depRow(D("HO"))).status, "OPEN", "ไม่เขียน");
      V(await call("decideBelowMin", tc("oa"), await inp(), { now: NOW }), "OWNER"); const d = await depRow(D("HO"));
      eq([d.status, d.cancelKind, num(d.held), (await bk(h.id)).status, (await q(`SELECT 1 FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [D("HO")])).length, (await outRows(D("HO"))).length], ["CANCELLED", "MIN_NOT_MET", 0, "CANCELLED", 0, 0], "ผล");
    });
    await st("CD-16", "[บริการ] H5: decideBelowMin CANCEL บนรอบต่ำกว่าขั้นต่ำที่มีคน สำเร็จแล้ว เรียกซ้ำด้วยกุญแจเดิม (เนื้อหาเดิม) ⇒ ok + replayed (ตรวจกุญแจก่อน \"ยังต่ำกว่าขั้นต่ำ\") · ไม่มีแถวผล/อีเวนต์เพิ่ม", async () => { // ORACLE-EDIT T1.6 รอบ 6
      needFix(); const m = await mkMini("H5", { minPax: 8, unpaid: false }); const K = `h5${hex(6)}`; const inp = { unitId: uA, departureId: m.dep, decision: "CANCEL", reason: "คนไม่ครบขั้นต่ำ", confirmBookings: 1, expectedVersion: num((await depRow(m.dep)).version), idempotencyKey: K };
      V(await call("decideBelowMin", tc("oa"), inp, { now: NOW }), "ครั้งแรก"); const n0 = (await outRows(m.dep)).length, e0 = (await outbox("trips.booking.cancel_choice_offered")).length;
      const r = await call("decideBelowMin", tc("oa"), inp, { now: NOW }); ok(r.ok === true && replayedOf(r), `ซ้ำ: ${fmt(r)}`);
      eq([(await outRows(m.dep)).length, (await outbox("trips.booking.cancel_choice_offered")).length], [n0, e0], "ไม่เพิ่ม");
    });
  });

  // ═══════════════ GD. รั้วผู้เขียนอื่น (§6) — ก่อนงวดของ dC ถูกปิด ═══════════════
  await gated("GD", "รั้วผู้เขียนอื่นบนรอบที่ร้านยกเลิก (ใบ §6)", async () => {
    await st("GD-1", "[งาน] runPaymentDue ณ NOW + 2 วัน (หน่วยตั้ง AUTO_RELEASE ก่อนจองฟิกซ์เจอร์ ⇒ snapshot ทุกใบจด AUTO_RELEASE) ไม่เลือกการจองของ dC: งวดของ b2 b3 b11 (OPEN เลยกำหนด) ไม่เปลี่ยน · ไม่มี outbox trips.payment.* ใหม่ · ไม่มีคำขอคืนเงินใหม่ · ตัวควบคุม: การจองใหม่บน dQ (งวดเลยกำหนด) ⇒ OVERDUE + คำขอ AUTO_RELEASE", async () => {
      needC(); const qa = await mkBk("qa", "Q"); await payOk(qa, num((await dues(qa.id))[0]?.amountSatang));
      const ids = ["b2", "b3", "b11"].map((k) => B(k).id); const snap = async () => fmt(await q<Rec>(`SELECT "bookingId", seq, status FROM "TripPaymentDue" WHERE "bookingId" = ANY($1::text[]) ORDER BY "bookingId", seq`, [ids]));
      const s0 = await snap(); const r0 = (await q(`SELECT 1 FROM "TripRefundRequest" WHERE "bookingId" = ANY($1::text[])`, [ids])).length;
      const ev = async () => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type LIKE 'trips.payment.%' AND payload->>'bookingId' = ANY($2::text[])`, [tA, ids]))[0]?.n ?? 0; const e0 = await ev();
      const act = await q<{ a: string | null }>(`SELECT "policySnapshot"->'policy'->'trips'->'values'->>'trips.pay.overdueAction' AS a FROM "TripBooking" WHERE id = ANY($1::text[])`, [[...ids, qa.id]]);
      ok(act.length === 4 && act.every((x) => x.a === "AUTO_RELEASE"), `snapshot ไม่ได้จด AUTO_RELEASE (ฟิกซ์เจอร์ผิด): ${fmt(act)}`); // ORACLE-EDIT T1.6 รอบ 3
      const j = asRec(await fn("runPaymentDue")(addMs(NOW, 2 * DAY), { tenantIds: [tA] })) ?? {}; ok(num(j.overdue) >= 1 && num(j.autoReleased) >= 1, `งาน: ${fmt(j)}`);
      eq([await snap() === s0, (await q(`SELECT 1 FROM "TripRefundRequest" WHERE "bookingId" = ANY($1::text[])`, [ids])).length - r0, await ev() - e0], [true, 0, 0], "dC ไม่ถูกแตะ");
      const qd = await dues(qa.id); const qr0 = await reqs(qa.id); ok(qd.some((d) => d.status === "OVERDUE") && qr0.length === 1 && qr0[0]?.by === "SYSTEM" && qr0[0]?.reasonKind === "CUSTOMER", `ตัวควบคุม qa ${fmt(qr0.map((x) => [x.by, x.reasonKind, x.status]))}: งวด ${fmt(qd.map((d) => d.status))} คำขอ ${(await reqs(qa.id)).length}`);
    });
    await st("GD-2", "[บริการ] ของเดิมที่ทำเป็นข้อสอบ (N14) บน dC: bookTripsNow (PAY_LATER/PAY_NOW) · placeHold · joinWaitlist ⇒ ปฏิเสธ · approveTripBooking p1 ⇒ ปฏิเสธ · convertHold ถือที่ของ h1 ⇒ ปฏิเสธ · runExpireHolds / runMinPaxCheck / offerWaitlistForDeparture ⇒ ไม่เปลี่ยนรอบ · ตัวนับ/จำนวนการจองไม่เปลี่ยน", async () => {
      needC(); const d0 = await depRow(D("C")); const n0 = (await q(`SELECT 1 FROM "TripBooking" WHERE "departureId" = $1`, [D("C")])).length; const bad: string[] = [];
      const ctx = staff(); const lines = [lineOf(D("C"), "PR", 1)]; const qr = await call("quoteTrips", ctx, { lines }, {}); const qv = asRec(qr.value) ?? {};
      for (const m of ["PAY_LATER", "PAY_NOW"]) { const r = qr.ok === true ? await call("bookTripsNow", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `g2${hex(5)}`, booker: { name: "ลูกค้าใหม่", phone: "0811112222" }, pay: { method: m } }, {}) : qr; if (r.ok === true) bad.push(`bookTripsNow ${m} สำเร็จ`); }
      if ((await call("placeHold", ctx, { departureId: D("C"), qty: 1, idempotencyKey: `g2h${hex(5)}` })).ok === true) bad.push("placeHold สำเร็จ");
      if ((await call("joinWaitlist", ctx, { departureId: D("C"), qty: 1, partyId: rid("pty"), idempotencyKey: `g2w${hex(5)}` })).ok === true) bad.push("joinWaitlist สำเร็จ");
      if ((await call("approveTripBooking", ctx, { bookingId: B("p1").id, expectedVersion: num((await bk(B("p1").id)).version), decision: "APPROVE" })).ok === true) bad.push("approve p1 สำเร็จ");
      const hid = (await q<Rec>(`SELECT id FROM "TripHold" WHERE "bookingId" = $1`, [B("h1").id]))[0]?.id; if (hid && (await call("convertHold", ctx, { holdId: hid, idempotencyKey: `g2c${hex(5)}` })).ok === true) bad.push("convertHold สำเร็จ");
      await call("runExpireHolds", addMs(NOW, DAY), { tenantIds: [tA] }); await call("runMinPaxCheck", addMs(NOW, DAY), { tenantIds: [tA] });
      const off = WAIT.mod?.offerWaitlistForDeparture; if (typeof off === "function") { try { await (off as AnyFn)(tA, uA, D("C"), NOW, "qc.t16"); } catch { /* ปฏิเสธได้ */ } }
      const d1 = await depRow(D("C"));
      if (d1.status !== "CANCELLED" || num(d1.sold) !== num(d0.sold) || num(d1.held) !== 0 || num(d1.version) !== num(d0.version)) bad.push(`รอบเปลี่ยน ${fmt([d1.status, d1.sold, d1.held, d1.version])}`);
      if ((await q(`SELECT 1 FROM "TripBooking" WHERE "departureId" = $1`, [D("C")])).length !== n0) bad.push("มีการจองใหม่");
      if ((await q(`SELECT 1 FROM "TripWaitlist" WHERE "departureId" = $1 AND status IN ('WAITING','OFFERED')`, [D("C")])).length) bad.push("รายการรอเปิด");
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("GD-3", "[บริการ] returnSold / moveSold มือ (trips.seat.manage) บน dC ⇒ ปฏิเสธ · ตัวนับ dC และ dQ ไม่เปลี่ยน", async () => {
      needC(); const c0 = await depRow(D("C")), q0 = await depRow(D("Q")); const ctx = staff();
      const r1 = await call("returnSold", ctx, { departureId: D("C"), qty: 1 }); const r2 = await call("moveSold", ctx, { fromDepartureId: D("C"), toDepartureId: D("Q"), qty: 1 });
      ok(r1.ok === false && r2.ok === false, `returnSold ${fmt(r1)} · moveSold ${fmt(r2)}`);
      const c1 = await depRow(D("C")), q1 = await depRow(D("Q")); eq([c1.sold, c1.version, q1.sold], [c0.sold, c0.version, q0.sold], "ตัวนับ");
    });
    await st("GD-4", "[บริการ] setDepartureStatus (OPEN) / setDepartureCapacity / assignResource บน dC ⇒ ปฏิเสธ (ของเดิม) · รอบไม่เปลี่ยน", async () => {
      needC(); const c0 = await depRow(D("C")); const res = (await q<Rec>(`SELECT "resourceId" FROM "TripResourceUse" WHERE id = $1`, [RU.C]))[0]?.resourceId;
      const rs = [await call("setDepartureStatus", tc("oa"), { unitId: uA, departureId: D("C"), status: "OPEN" }, { now: NOW }), await call("setDepartureCapacity", tc("oa"), { unitId: uA, departureId: D("C"), capacity: 30 }, { now: NOW }),
        await call("assignResource", tc("oa"), { unitId: uA, departureId: D("C"), resourceId: res })];
      ok(rs.every((r) => r.ok === false), fmt(rs)); const c1 = await depRow(D("C")); eq([c1.status, c1.capacity, c1.version], [c0.status, c0.capacity, c0.version], "รอบ");
    });
    await st("GD-5", "[บริการ] เปลี่ยนการจองข้ามรอบที่ร้านยกเลิก: changeTripBooking b1 (dC → dQ ราคาเท่ากัน) ⇒ ปฏิเสธ (ทางเดียวคือ resolve) · การจอง q1 (dQ → dC) ⇒ ปฏิเสธ · cancelTripBooking b1 EXECUTE ⇒ STATE_CONFLICT DEPARTURE_CANCELLED_USE_RESOLVE · ไม่เขียน", async () => {
      needC(); const ctx = staff(); const chg = async (b: Bk, to: string) => { const ln = lineOf(to, "PR", (await q<{ n: number }>(`SELECT sum(qty)::int AS n FROM "TripBookingItem" WHERE "bookingId" = $1 AND kind = 'SEAT' AND active`, [b.id]))[0]?.n ?? 1);
        const qt = await call("quoteTrips", ctx, { lines: [ln] }, {}); const qv = asRec(qt.value) ?? {};
        return call("changeTripBooking", ctx, { bookingId: b.id, expectedVersion: num((await bk(b.id)).version), line: ln, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `g5${hex(6)}` }, {}); };
      const r1 = await chg(B("b1"), D("Q")), r2 = await chg(B("q1"), D("C")); ok(r1.ok === false && r2.ok === false, `b1→dQ ${fmt(r1)} · q1→dC ${fmt(r2)}`);
      codeR(await call("cancelTripBooking", ctx, { bookingId: B("b1").id, mode: "EXECUTE", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `g5c${hex(5)}` }), "STATE_CONFLICT", "cancelTripBooking", "DEPARTURE_CANCELLED_USE_RESOLVE");
      eq([(await bk(B("b1").id)).departureId, (await bk(B("b1").id)).status, (await bk(B("q1").id)).departureId, (await reqs(B("b1").id)).length], [D("C"), "PAID", D("Q"), 0], "ไม่เขียน");
    });
    // ORACLE-EDIT T1.6 รอบ 4 (รายการขาดของผู้ตรวจเงิน)
    await st("GD-6", "[งาน] คิวเตือนงวด (runPaymentDue · trips.pay.reminderDaysBefore [7, 1] ตั้งชั่วคราว) ข้ามรอบที่ร้านยกเลิก: รอบ RM1 (ยกเลิก) กับ RM2 (ตัวควบคุม) จ่ายมัดจำแล้ว งวดที่ 2 ครบ 2027-04-30 · งาน ณ 2027-04-24 ⇒ RM2 ได้ trips.payment.due_soon · RM1 ไม่ได้ · งวด RM1 ไม่เปลี่ยน", async () => {
      needFix(); const mk = async (tag: string) => { await mkDep(tag, "2027-05-20", { hm: tag === "RM1" ? "09:10" : "09:20" }); const b = await mkBk(`${tag}b`, tag); await payOk(b, num((await dues(b.id))[0]?.amountSatang)); return b; };
      const r1 = await mk("RM1"), r2 = await mk("RM2"); V(await cancelSvc("oa", D("RM1"), { confirm: 1 }), "ยกเลิก RM1");
      const dueIds = async (b: Bk) => (await dues(b.id)).map((d) => String(d.id)); const soon = async (b: Bk) => { const ids = await dueIds(b); return (await outbox("trips.payment.due_soon")).filter((e) => ids.some((x) => e.idempotencyKey.includes(x))).length; };
      const s1 = fmt(await dues(r1.id)); await setV(tA, "oa", [unitSet(uA, "trips.pay.reminderDaysBefore", [7, 1])]);
      try { await fn("runPaymentDue")(new Date("2027-04-24T05:00:00Z"), { tenantIds: [tA] }); } finally { await setV(tA, "oa", [unitSet(uA, "trips.pay.reminderDaysBefore", [])]); }
      eq([await soon(r2) >= 1, await soon(r1), fmt(await dues(r1.id)) === s1], [true, 0, true], "เตือน");
    });
  });

  // ═══════════════ RF. คืนเงินเต็ม (N4 N5 N9) ═══════════════
  await gated("RF", "คืนเงินเต็ม (ใบ §4.1 §5.2)", async () => {
    const flagOk = (r: Rec, amount: number, kind: string, pt?: number): string[] => {
      const c = asRec(r.computed) ?? {}; const bad: string[] = [];
      if (r.status !== "APPROVED" && r.status !== "DONE") bad.push(`status ${r.status}`); if (num(r.amountSatang) !== amount) bad.push(`amount ${r.amountSatang} ≠ ${amount}`);
      if (r.reasonKind !== kind) bad.push(`reasonKind ${r.reasonKind}`); if (c.path !== "DEPARTURE_CANCEL" || c.fullRefund !== true || num(c.refundBp) !== 10_000) bad.push(`computed ${fmt([c.path, c.fullRefund, c.refundBp])}`);
      if (pt !== undefined && num(c.refundPassThroughSatang) !== pt) bad.push(`pt ${c.refundPassThroughSatang} ≠ ${pt}`);
      return bad;
    };
    await st("RF-1", "[บริการ] resolve REFUND b2 (มัดจำ TRIP_ONLY) ⇒ คำขอ APPROVED ทันที 210,000 · reasonKind EXTERNAL · computed.path DEPARTURE_CANCEL · fullRefund · refundBp 10000 · pt 0 · audit trips.refund.approve ผู้กระทำ SYSTEM · แถวผล REFUND + refundRequestId · ไม่ผ่าน X12", async () => {
      needC(); V(await resolveSvc("oa", B("b2"), "REFUND"), "REFUND b2"); const r = await flaggedOf(B("b2"));
      const bad = flagOk(r, DEP_B2, "EXTERNAL", 0); const o = await outOf(B("b2")); if (o.choice !== "REFUND" || o.refundRequestId !== r.id) bad.push(`แถวผล ${fmt([o.choice, o.refundRequestId])}`);
      const au = (await audits("trips.refund.approve")).filter((a) => a.targetId === r.id); if (!au.some((a) => a.actorType === "SYSTEM")) bad.push("ไม่มี audit อนุมัติของ SYSTEM");
      ok(bad.length === 0, bad.join(" · ")); REQ.b2 = String(r.id);
    });
    await st("RF-2", "[บริการ] resolve REFUND b6 (มีหลักฐานซื้อค่าอุทยาน) ⇒ 410,000 (เก็บแทน 60,000 คืนด้วย) · b7 ⇒ 410,000 (ไม่ใช่ 0 ของตารางลูกค้า) · b8 ⇒ 410,000 (ไม่ใช่ 235,000 ของ T21 50%) · ทุกใบมีป้าย · แถวผล REFUND", async () => {
      needC(); const bad: string[] = [];
      for (const k of ["b6", "b7", "b8"]) { const r0 = await resolveSvc("oa", B(k), "REFUND"); if (r0.ok !== true) { bad.push(`${k}: ${fmt(r0)}`); continue; } const r = await flaggedOf(B(k)); bad.push(...flagOk(r, ONE, "EXTERNAL", PARK).map((x) => `${k} ${x}`)); REQ[k] = String(r.id); if ((await outOf(B(k))).choice !== "REFUND") bad.push(`${k} แถวผล`); }
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("RF-3", "[บริการ] B3 ทางทั่วไปปิดบน b1 (PENDING): requestTripRefund เหตุ CUSTOMER และ EXTERNAL ⇒ STATE_CONFLICT DEPARTURE_CANCELLED_USE_RESOLVE · ทางลูกค้า verify → quoteBookSelfCancel ⇒ ok:false DEPARTURE_CANCELLED_USE_RESOLVE · ไม่มีคำขอเกิด", async () => {
      needC(); const b = B("b1");
      codeR(await reqRefund(b), "STATE_CONFLICT", "CUSTOMER", "DEPARTURE_CANCELLED_USE_RESOLVE"); codeR(await reqRefund(b, { reasonKind: "EXTERNAL" }), "STATE_CONFLICT", "EXTERNAL", "DEPARTURE_CANCELLED_USE_RESOLVE");
      const sq = await selfQuote(b, NOW); ok(sq.ok === false && fmt(sq).includes("DEPARTURE_CANCELLED_USE_RESOLVE"), `ทางลูกค้า: ${fmt(sq)}`);
      eq((await reqs(b.id)).length, 0, "คำขอ");
    });
    await st("RF-4", "[บริการ] B2 requote คง 100%: คำขอ b6 APPROVED → เพิ่ม TripPassThroughEvidence ใหม่ (ข้อเท็จจริงเปลี่ยน) → executeTripRefund ⇒ ok หรือ QUOTE_REFRESHED ยอด 410,000 แล้วอนุมัติซ้ำให้เอง (ไม่ค้าง QUOTED) · execute ซ้ำได้ ⇒ DONE · REFUNDED 410,000 (pt 60,000) · การจอง CANCELLED · ค่าคงที่เงิน", async () => {
      needC(); const b = B("b6"), id = REQ.b6; ok(id, "RF-2 ไม่ผ่าน");
      await insertRow("TripPassThroughEvidence", { id: rid("ev"), tenantId: tA, unitId: uA, departureId: D("C"), bookingId: b.id, extraKind: "PARK_FEE", paidToPayee: "กรมอุทยาน (ใบที่ 2)", amountSatang: 0, paidAt: addMs(NOW, HOUR), fileIds: [], updatedAt: new Date() });
      const x1 = await execute(b, id, { now: addMs(NOW, 2 * HOUR) }); const bad: string[] = [];
      if (x1.ok !== true) { if (!tags(x1).includes("QUOTE_REFRESHED") || num(asRec(x1.details)?.amountSatang) !== ONE) bad.push(`execute 1: ${fmt(x1)}`); const r = await reqRow(String(id)); if (r.status !== "APPROVED" || num(r.amountSatang) !== ONE) bad.push(`หลัง requote ${r.status}/${r.amountSatang}`);
        const x2 = await execute(b, id, { now: addMs(NOW, 3 * HOUR) }); if (x2.ok !== true) bad.push(`execute 2: ${fmt(x2)}`); }
      const rf = await evs(b.id, "REFUNDED"); const r = await reqRow(String(id));
      eq([bad, r.status, rf.reduce((s, x) => s + num(x.amountSatang), 0), rf.reduce((s, x) => s + num(x.passThroughSatang), 0), (await bk(b.id)).status, await moneyInv(b.id)], [[], "DONE", ONE, PARK, "CANCELLED", []], "b6");
    });
    await st("RF-5", "[บริการ] execute end-to-end การจ่ายบางส่วน TRIP_ONLY (b2): DONE · REFUNDED 210,000 pt 0 ตามใบรับ (ไม่ OVER_REFUND) · งวดที่เหลือ CANCELLED · การจอง CANCELLED · ที่นั่งคืน 2 · ค่าคงที่เงิน/ที่นั่ง · b7 execute ⇒ DONE 410,000", async () => {
      needC(); const s0 = num((await depRow(D("C"))).sold); const x = await execute(B("b2"), REQ.b2); ok(x.ok === true, `execute b2: ${fmt(x)}`);
      const rf = await evs(B("b2").id, "REFUNDED"); const ds = await dues(B("b2").id);
      eq([rf.reduce((s, y) => s + num(y.amountSatang), 0), rf.reduce((s, y) => s + num(y.passThroughSatang), 0), (await bk(B("b2").id)).status, ds.filter((d) => num(d.paidSatang) < num(d.amountSatang)).every((d) => d.status === "CANCELLED"), s0 - num((await depRow(D("C"))).sold), await moneyInv(B("b2").id)],
        [DEP_B2, 0, "CANCELLED", true, 2, []], "b2");
      ok((await execute(B("b7"), REQ.b7)).ok === true, "execute b7"); eq([(await reqRow(REQ.b7 ?? "")).status, (await bk(B("b7").id)).status], ["DONE", "CANCELLED"], "b7"); await seatInv(D("C"), "dC");
    });
    await st("RF-6", "[บริการ] decideTripRefund บนคำขอที่มีป้าย (แถวตรง: คำขอ b8 กลับ QUOTED): manualDeltaSatang −1 และ +1 ⇒ VALIDATION DEPARTURE_CANCEL_FULL_REFUND ไม่เขียน · อนุมัติไม่มี delta ⇒ APPROVED 410,000", async () => {
      needC(); const id = REQ.b8; ok(id, "RF-2 ไม่ผ่าน"); await pool.query(`UPDATE "TripRefundRequest" SET status = 'QUOTED' WHERE id = $1`, [id]);
      codeR(await decide(B("b8"), id, { delta: -1 }), "VALIDATION", "delta −1", "DEPARTURE_CANCEL_FULL_REFUND"); codeR(await decide(B("b8"), id, { delta: 1 }), "VALIDATION", "delta +1", "DEPARTURE_CANCEL_FULL_REFUND");
      eq([(await reqRow(id)).status, num((await reqRow(id)).amountSatang)], ["QUOTED", ONE], "ไม่เขียน");
      V(await decide(B("b8"), id), "อนุมัติ"); eq([(await reqRow(id)).status, num((await reqRow(id)).amountSatang), num((await reqRow(id)).manualDeltaSatang)], ["APPROVED", ONE, 0], "อนุมัติ");
    });
    await st("RF-7", "[บริการ] N9 + N1: สินค้า PR2 ตั้ง T22 = [MOVE_DATE] · 0 วัน ⇒ ยกเลิก dC2 (SHOP_FAULT) ⇒ cancelOptions [MOVE_DATE, REFUND_100] · decideBy = สิ้นวัน 15 เม.ย. · resolve REFUND ณ เลยเส้นตาย 2 วัน ⇒ ได้ (APPROVED 410,000 · SHOP_FAULT)", async () => {
      needFix(); await mkDep("C2", "2027-04-28", { prod: "PR2" }); const c1 = await mkBk("c1", "C2", { prod: "PR2" }); await payOk(c1, ONE); await mkBk("c2", "C2", { prod: "PR2", promo: PROMO });
      V(await cancelSvc("oa", D("C2"), { kind: "SHOP_FAULT", confirm: 2 }), "ยกเลิก dC2"); const d = await depRow(D("C2"));
      eq([d.cancelOptions, isoOf(d.cancelDecideBy)], [["MOVE_DATE", "REFUND_100"], "2027-04-15T16:59:59.999Z"], "รอบ");
      V(await resolveSvc("oa", c1, "REFUND", { now: addMs(NOW, 2 * DAY) }), "REFUND หลังเส้นตาย"); const bad = flagOk(await flaggedOf(c1), ONE, "SHOP_FAULT"); ok(bad.length === 0, bad.join(" · "));
    });
    await st("RF-8", "[บริการ] withdrawTripRefund คำขอที่มีป้ายของ b8 (ผู้มีสิทธิ์อนุมัติ · canDecide) ⇒ WITHDRAWN · แถวผลกลับ PENDING · resolve REFUND ใหม่ (คีย์ใหม่) ⇒ คำขอใหม่ APPROVED 410,000 · แถวผลชี้คำขอใหม่", async () => {
      needC(); const old = REQ.b8; ok(old, "RF-6 ไม่ผ่าน");
      V(await call("withdrawTripRefund", staff(), { requestId: old, reason: "ลูกค้าขอเปลี่ยนใจ", idempotencyKey: `w${hex(6)}` }, { canDecide: true }), "ถอน");
      eq([(await reqRow(old)).status, (await outOf(B("b8"))).choice], ["WITHDRAWN", "PENDING"], "หลังถอน");
      V(await resolveSvc("oa", B("b8"), "REFUND"), "ยื่นใหม่"); const r = await flaggedOf(B("b8")); ok(r.id !== old, "ไม่ใช่คำขอใหม่");
      const bad = flagOk(r, ONE, "EXTERNAL"); const o = await outOf(B("b8")); if (o.choice !== "REFUND" || o.refundRequestId !== r.id) bad.push(`แถวผล ${fmt([o.choice, o.refundRequestId])}`); ok(bad.length === 0, bad.join(" · ")); REQ.b8 = String(r.id);
    });
    await st("RF-9", "[หน้า] ลิ้นชักการจอง (BookingDrawer เรนเดอร์จริง · VM ณ เวลาฉีด): คำขอที่อนุมัติแล้วยังไม่บันทึกโอน (b8) ณ อนุมัติ + 3 วัน 1 นาที ⇒ มี trips-bk-refund-transfer-due · ณ + 2 วัน ⇒ ไม่มี (N5 · ภายในร้าน)", async () => {
      needC(); const at = (await audits("trips.refund.approve")).filter((a) => a.targetId === REQ.b8).map((a) => new Date(String(a.createdAt)).getTime()); ok(at.length, "ไม่มี audit อนุมัติของคำขอ b8");
      const t0 = NOW.getTime(); // บริการอนุมัติด้วยนาฬิกาฉีด NOW
      eq([has(await drawerAt("oa", B("b8"), new Date(t0 + 3 * DAY + 60_000)), "trips-bk-refund-transfer-due"), has(await drawerAt("oa", B("b8"), new Date(t0 + 2 * DAY)), "trips-bk-refund-transfer-due")], [true, false], "คำเตือน");
    });
    // ORACLE-EDIT T1.6 รอบ 3 (ข้อเบี่ยง 1–2 ของผู้สร้าง): requote ของคำขอที่มีป้าย ⇒ ยังเต็ม · จบที่ APPROVED · audit บอกว่าใคร/อะไรอนุมัติ
    await st("RF-10", "[บริการ] requote ของคำขอมีป้าย (รอบเล็ก RQ): resolve REFUND (ผู้ยื่น USER = OWNER) → เพิ่มหลักฐานเก็บแทน → execute ⇒ QUOTE_REFRESHED ยอด 410,000 · คำขอ APPROVED · fullRefund · refundBp 10000 · gen ≥ 1 · audit: trips.refund.request (USER ผู้กด) · trips.refund.approve ≥ 2 แถว SYSTEM ผู้กระทำ trips.departureCancel.autoApprove (F3) · trips.refund.requote ≥ 1 และ after.status = สถานะแถวจริง APPROVED (F3) · execute ซ้ำ ⇒ DONE 410,000", async () => {
      needFix(); const m = await mkMini("RQ", { unpaid: false }); V(await cancelSvc("oa", m.dep, { confirm: 1 }), "ยกเลิก RQ"); const b = m.paid as Bk;
      V(await resolveSvc("oa", b, "REFUND"), "REFUND"); const r0 = await flaggedOf(b); const id = String(r0.id);
      await insertRow("TripPassThroughEvidence", { id: rid("ev"), tenantId: tA, unitId: uA, departureId: m.dep, bookingId: b.id, extraKind: "PARK_FEE", paidToPayee: "กรมอุทยาน", amountSatang: PARK, paidAt: addMs(NOW, HOUR), fileIds: [], updatedAt: new Date() });
      const x1 = await execute(b, id, { now: addMs(NOW, 2 * HOUR) }); const bad: string[] = [];
      if (x1.ok === true) bad.push("execute แรกสำเร็จโดยไม่ requote (หลักฐานใหม่ไม่ถูกนับเป็นข้อเท็จจริงเปลี่ยน)"); else if (!tags(x1).includes("QUOTE_REFRESHED") || num(asRec(x1.details)?.amountSatang) !== ONE) bad.push(`execute แรก ${fmt(x1)}`);
      const r1 = await reqRow(id); const c1 = asRec(r1.computed) ?? {};
      if (r1.status !== "APPROVED" || num(r1.amountSatang) !== ONE || c1.fullRefund !== true || num(c1.refundBp) !== 10_000 || !(num(c1.gen) >= 1)) bad.push(`หลัง requote ${fmt([r1.status, r1.amountSatang, c1.fullRefund, c1.refundBp, c1.gen])}`);
      const au = async (a: string) => (await audits(a)).filter((x) => x.targetId === id);
      const rq = await au("trips.refund.request"), apv = await au("trips.refund.approve"), rqt = await au("trips.refund.requote");
      if (!(rq.length === 1 && rq[0]?.actorType === "USER" && rq[0]?.actorId === U.oa?.userId)) bad.push(`audit ยื่น ${fmt(rq.map((x) => [x.actorType, x.actorId]))}`);
      const isAA = (x: Rec) => x.actorType === "SYSTEM" && (x.actorId === "trips.departureCancel.autoApprove" || JSON.stringify(x.after ?? {}).includes("trips.departureCancel.autoApprove")); // ORACLE-EDIT T1.6 รอบ 4 (F3)
      if (!(apv.length >= 2 && apv.every(isAA))) bad.push(`audit อนุมัติ (F3 ต้องเป็น trips.departureCancel.autoApprove) ${fmt(apv.map((x) => [x.actorType, x.actorId, asRec(x.after)?.auto]))}`);
      if (rqt.length < 1 || !rqt.every((x) => asRec(x.after)?.status === r1.status)) bad.push(`audit requote (F3 after.status = ${r1.status}) ${fmt(rqt.map((x) => asRec(x.after)?.status))}`);
      const x2 = await execute(b, id, { now: addMs(NOW, 3 * HOUR) }); if (x2.ok !== true) bad.push(`execute ซ้ำ ${fmt(x2)}`);
      const rf = (await evs(b.id, "REFUNDED")).reduce((s0, x) => s0 + num(x.amountSatang), 0);
      eq([bad, (await reqRow(id)).status, rf], [[], "DONE", ONE], "requote");
    });
    // ORACLE-EDIT T1.6 รอบ 4 (F4 F5 F6)
    await st("RF-11", "[บริการ] F4: resolve REFUND ด้วยกุญแจ K ⇒ คำขอ r1 · ถอน r1 (canDecide) · เรียกซ้ำด้วยกุญแจ K ⇒ ไม่ replay ความสำเร็จเก่า (ได้ STATE_CONFLICT หรือผลปัจจุบันที่ไม่ใช่ replayed) · แถวผลไม่ชี้ r1 · คำขอใหม่ไม่เกิน 1 ใบ", async () => {
      needFix(); const m = await mkMini("IK", { unpaid: false }); V(await cancelSvc("oa", m.dep, { confirm: 1 }), "ยกเลิก IK"); const b = m.paid as Bk; const K = `ik${hex(6)}`;
      V(await resolveSvc("oa", b, "REFUND", { key: K }), "REFUND"); const r1 = String((await flaggedOf(b)).id);
      V(await call("withdrawTripRefund", staff(), { requestId: r1, reason: "ลูกค้าเปลี่ยนใจ", idempotencyKey: `w${hex(6)}` }, { canDecide: true }), "ถอน");
      const n0 = (await reqs(b.id)).length; const r = await resolveSvc("oa", b, "REFUND", { key: K }); const o = await outOf(b); const bad: string[] = [];
      if (r.ok === true && replayedOf(r)) bad.push(`replay ความสำเร็จเก่า ${fmt(r).slice(0, 100)}`); if (r.ok !== true && !tags(r).includes("STATE_CONFLICT")) bad.push(`ผล ${fmt(r).slice(0, 100)}`);
      if (o.refundRequestId === r1) bad.push("แถวผลชี้คำขอที่ถอนแล้ว"); if ((await reqs(b.id)).length - n0 > 1) bad.push("คำขอเพิ่มเกิน 1");
      if (r.ok === true && (o.choice !== "REFUND" || !o.refundRequestId)) bad.push(`ok แต่แถวผล ${fmt([o.choice, o.refundRequestId])}`);
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("RF-12", "[หน้า] F5: คำเตือนโอนค้างนับจากการอนุมัติครั้งแรก — คำขอมีป้ายอนุมัติ ณ NOW · requote ณ NOW + 4 วัน (หลักฐานใหม่ → execute ⇒ QUOTE_REFRESHED อนุมัติซ้ำ) · ลิ้นชัก ณ NOW + 5 วัน (1 วันหลัง requote) ⇒ ยังมี trips-bk-refund-transfer-due", async () => {
      needFix(); const m = await mkMini("WT", { unpaid: false }); V(await cancelSvc("oa", m.dep, { confirm: 1 }), "ยกเลิก WT"); const b = m.paid as Bk;
      V(await resolveSvc("oa", b, "REFUND"), "REFUND"); const id = String((await flaggedOf(b)).id);
      await insertRow("TripPassThroughEvidence", { id: rid("ev"), tenantId: tA, unitId: uA, departureId: m.dep, bookingId: b.id, extraKind: "PARK_FEE", paidToPayee: "กรมอุทยาน", amountSatang: PARK, paidAt: addMs(NOW, DAY), fileIds: [], updatedAt: new Date() });
      const x = await execute(b, id, { now: addMs(NOW, 4 * DAY) }); ok(x.ok !== true && tags(x).includes("QUOTE_REFRESHED") && (await reqRow(id)).status === "APPROVED", `requote ไม่เกิด ${fmt(x).slice(0, 100)}`);
      ok(has(await drawerAt("oa", b, addMs(NOW, 5 * DAY)), "trips-bk-refund-transfer-due"), "ไม่มีคำเตือน (นับจาก requote แทนการอนุมัติครั้งแรก)");
    });
    await st("RF-13", "[บริการ] F6: การจองสกุลเงินอื่น (แถวตรง: USD หลังยกเลิกรอบ) ⇒ resolve REFUND ถูกปฏิเสธด้วยรหัสชัด (CURRENCY_NOT_ALLOWED / CURRENCY_NOT_THB) · ไม่มีคำขอ · แถวผล PENDING", async () => {
      needFix(); const m = await mkMini("FX", { unpaid: false }); V(await cancelSvc("oa", m.dep, { confirm: 1 }), "ยกเลิก FX"); const b = m.paid as Bk;
      await pool.query(`UPDATE "TripBooking" SET currency = 'USD', "fxRateMicros" = 36000000 WHERE id = $1`, [b.id]); // แถวตรง (สกุลอื่นยังสร้างผ่านบริการไม่ได้ · L1.x)
      const r = await resolveSvc("oa", b, "REFUND"); ok(r.ok === false && ["CURRENCY_NOT_ALLOWED", "CURRENCY_NOT_THB"].some((t) => tags(r).includes(t)), `ผล ${fmt(r)}`);
      eq([(await reqs(b.id)).length, (await outOf(b)).choice], [0, "PENDING"], "ไม่เขียน");
    });
  });

  // ═══════════════ NM. ทางไม่มีเงิน / เงินเข้าหลังยกเลิก ═══════════════
  await gated("NM", "ทางไม่มีเงิน · เงินเข้าหลังยกเลิก (ใบ §4.3–§4.5)", async () => {
    await st("NM-1", "[บริการ] ทางเลือกผิดทาง ⇒ ไม่เขียน: REFUND บน b3 (ไม่มีเงิน) ⇒ VALIDATION NO_MONEY_USE_CLOSE · NO_MONEY บน b1 (มีเงิน) ⇒ VALIDATION HAS_MONEY_USE_REFUND · MOVE บน b1 ไม่มีปลายทาง/consent ⇒ VALIDATION (ORACLE-EDIT a2) · NO_MONEY b4 (เอเจนซี่ · แถวผล AGENCY_MONEY_HELD) ⇒ FORBIDDEN AGENCY_NOT_ENABLED [ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม) — เดิม VALIDATION ไม่มีเหตุผล] · expectedVersion เก่า ⇒ STATE_CONFLICT · การจองหน่วยอื่น ⇒ NOT_FOUND", async () => {
      needC(); codeR(await resolveSvc("oa", B("b3"), "REFUND"), "VALIDATION", "REFUND ไม่มีเงิน", "NO_MONEY_USE_CLOSE"); codeR(await resolveSvc("oa", B("b1"), "NO_MONEY"), "VALIDATION", "NO_MONEY มีเงิน", "HAS_MONEY_USE_REFUND");
      codeR(await resolveSvc("oa", B("b1"), "MOVE"), "VALIDATION", "MOVE ไม่มีปลายทาง/consent"); /* ORACLE-EDIT T1.6a2: เดิมตรึง MOVE_NOT_AVAILABLE_YET (a1) — ตอนนี้ตรึงเฉพาะ VALIDATION ไม่เขียน (จริงทั้งก่อน/หลัง a2) · ทาง MOVE ทั้งหมดอยู่ที่กลุ่ม MV */ codeR(await resolveSvc("oa", B("b4"), "NO_MONEY"), "FORBIDDEN", "เอเจนซี่ NO_MONEY", "AGENCY_NOT_ENABLED"); /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): เดิม VALIDATION (ไม่มีเหตุผล) */
      codeR(await resolveSvc("oa", B("b3"), "NO_MONEY", { version: num((await bk(B("b3").id)).version) - 1 }), "STATE_CONFLICT", "version เก่า");
      codeR(await resolveSvc("oa", B("x1"), "REFUND", { unit: uA }), "NOT_FOUND", "หน่วยอื่น");
      eq([(await outOf(B("b1"))).choice, (await outOf(B("b3"))).choice, (await outOf(B("b4"))).choice, (await bk(B("b3").id)).status, (await reqs(B("b1").id)).length], ["PENDING", "PENDING", "AGENCY_MONEY_HELD", "CONFIRMED", 0] /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): b4 PENDING → AGENCY_MONEY_HELD */, "ไม่เขียน");
    });
    await st("NM-2", "[บริการ] settleNoMoneyInTx ผ่าน resolve NO_MONEY: b3 ⇒ CANCELLED · ที่นั่ง −1 · งวดเปิด ⇒ CANCELLED · แถวผล NO_MONEY by STAFF · trips.booking.cancelled + cancel_choice_made NO_MONEY · audit trips.booking.cancel_choice · b4 (เอเจนซี่ มีเหตุผล) ⇒ FORBIDDEN AGENCY_NOT_ENABLED ไม่เขียน (ยัง CONFIRMED · แถวผล AGENCY_MONEY_HELD · ไม่มี booking.cancelled/choice_made) [ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม) — เดิม b4 ปิดแบบ NO_MONEY ได้] · c2 (dC2 มีโค้ด) ⇒ โปรโมชัน RELEASED · ยื่นซ้ำ ⇒ STATE_CONFLICT CHOICE_ALREADY_MADE", async () => {
      needC(); const s0 = num((await depRow(D("C"))).sold); const bad: string[] = [];
      V(await resolveSvc("oa", B("b3"), "NO_MONEY"), "b3");
      /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): b4 ⇒ ปฏิเสธ ไม่เขียน (เดิม V ok) */ { const b4 = B("b4"); const v0 = num((await bk(b4.id)).version); const r4 = await resolveSvc("oa", b4, "NO_MONEY", { reason: "เอเจนซี่แจ้งลูกค้าไม่ไปแล้ว" }); if (!(r4.ok === false && tags(r4).includes("FORBIDDEN") && tags(r4).includes("AGENCY_NOT_ENABLED"))) bad.push(`b4 ต้อง FORBIDDEN AGENCY_NOT_ENABLED ได้ ${fmt(r4)}`);
        const x4 = await bk(b4.id); if (x4.status !== "CONFIRMED" || num(x4.version) !== v0 || (await outOf(b4)).choice !== "AGENCY_MONEY_HELD") bad.push(`b4 ถูกเขียน ${x4.status} v${x4.version} ${(await outOf(b4)).choice}`);
        if ((await outbox("trips.booking.cancelled")).some((e) => asRec(e.payload)?.bookingId === b4.id) || (await outbox("trips.booking.cancel_choice_made")).some((e) => asRec(e.payload)?.bookingId === b4.id)) bad.push("b4 มีอีเวนต์ปิด"); }
      for (const k of ["b3"]) { /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): เดิม ["b3", "b4"] */
        const b = B(k); const o = await outOf(b); if (o.choice !== "NO_MONEY" || o.by !== "STAFF") bad.push(`${k} แถวผล ${o.choice}/${o.by}`);
        if ((await bk(b.id)).status !== "CANCELLED") bad.push(`${k} สถานะ`); if ((await dues(b.id)).some((d) => d.status === "OPEN" || d.status === "OVERDUE")) bad.push(`${k} งวดเปิด`);
        if (!(await outbox("trips.booking.cancelled")).some((e) => asRec(e.payload)?.bookingId === b.id)) bad.push(`${k} ไม่มี booking.cancelled`);
        if (!(await outbox("trips.booking.cancel_choice_made")).some((e) => asRec(e.payload)?.bookingId === b.id && asRec(e.payload)?.choice === "NO_MONEY")) bad.push(`${k} ไม่มี choice_made`);
        if (!(await audits("trips.booking.cancel_choice")).some((a) => a.targetId === b.id || JSON.stringify(a.after ?? {}).includes(b.id))) bad.push(`${k} ไม่มี audit`);
      }
      if (s0 - num((await depRow(D("C"))).sold) !== 1) bad.push(`ที่นั่งคืน ${s0 - num((await depRow(D("C"))).sold)} (ต้อง 1 — b3 · ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): เดิม 3 รวม b4)`);
      codeR(await resolveSvc("oa", B("b3"), "NO_MONEY"), "STATE_CONFLICT", "ซ้ำ", "CHOICE_ALREADY_MADE");
      if (BK.c2) { V(await resolveSvc("oa", B("c2"), "NO_MONEY"), "c2"); const pr = await q<Rec>(`SELECT status FROM "TripPromoRedemption" WHERE "bookingId" = $1`, [B("c2").id]); if (pr.map((x) => x.status).join() !== "RELEASED") bad.push(`c2 โปรโมชัน ${fmt(pr)}`); } else bad.push("ไม่มี c2 (RF-7 ไม่ผ่าน)");
      ok(bad.length === 0, bad.join(" · ")); await seatInv(D("C"), "dC");
    });
    await st("NM-3", "[บริการ] N13 เงินเข้าหลังยกเลิก (b11): resolve REFUND ⇒ APPROVED 123,000 · recordTripPayment สลิป 50,000 (STAFF) ⇒ ok · คำขอเดิม WITHDRAWN และคำขอใหม่ QUOTED 173,000 (มีป้าย · F1 ใบรับหลังยกเลิก ⇒ ไม่อนุมัติให้เอง) ในธุรกรรมเดียว · แถวผลชี้คำขอใหม่ · ผู้อนุมัติอนุมัติ ⇒ APPROVED · execute ⇒ DONE · REFUNDED pt = Σ pt ของใบรับ 2 ใบ · ไม่ OVER_REFUND · ค่าคงที่เงิน", async () => {
      needC(); const b = B("b11"); V(await resolveSvc("oa", b, "REFUND"), "REFUND"); const r1 = await flaggedOf(b); eq([r1.status, num(r1.amountSatang)], ["APPROVED", DEP_B11], "คำขอแรก");
      V(await pay(b, SLIP_B11, { now: addMs(NOW, HOUR) }), "สลิปหลังยกเลิก");
      const r2 = await flaggedOf(b); const bad: string[] = [];
      if ((await reqRow(String(r1.id))).status !== "WITHDRAWN") bad.push(`คำขอแรก ${(await reqRow(String(r1.id))).status}`); if (r2.id === r1.id || r2.status !== "QUOTED" || num(r2.amountSatang) !== DEP_B11 + SLIP_B11) bad.push(`คำขอใหม่ ${fmt([r2.status, r2.amountSatang])} (F1: ต้อง QUOTED)`); // ORACLE-EDIT T1.6 รอบ 4 (F1)
      const dz = await decide(b, r2.id, { now: addMs(NOW, 90 * 60_000) }); if (dz.ok !== true || (await reqRow(String(r2.id))).status !== "APPROVED" || num((await reqRow(String(r2.id))).amountSatang) !== DEP_B11 + SLIP_B11) bad.push(`อนุมัติ ${fmt(dz)}`); // ORACLE-EDIT T1.6 รอบ 4 (F1)
      const o = await outOf(b); if (o.choice !== "REFUND" || o.refundRequestId !== r2.id) bad.push(`แถวผล ${fmt([o.choice, o.refundRequestId])}`);
      const x = await execute(b, r2.id, { now: addMs(NOW, 2 * HOUR) }); if (x.ok !== true) bad.push(`execute ${fmt(x)}`);
      const rec = await evs(b.id, "RECEIVED"), rf = await evs(b.id, "REFUNDED"); const sum = (a: Rec[], f: string) => a.reduce((s, y) => s + num(y[f]), 0);
      if (sum(rf, "amountSatang") !== DEP_B11 + SLIP_B11 || sum(rf, "passThroughSatang") !== sum(rec, "passThroughSatang")) bad.push(`REFUNDED ${sum(rf, "amountSatang")}/pt ${sum(rf, "passThroughSatang")} ≠ ใบรับ pt ${sum(rec, "passThroughSatang")}`);
      ok(bad.length === 0, bad.join(" · ")); eq([(await bk(b.id)).status, await moneyInv(b.id)], ["CANCELLED", []], "b11");
    });
    await st("NM-4", "[บริการ] tripPaymentIntent บนการจองของรอบที่ร้านยกเลิก (b9) ⇒ STATE_CONFLICT DEPARTURE_CANCELLED (ไม่ขอเงินเพิ่ม) · ตัวควบคุม: q2 ไม่โดนรั้วนี้", async () => {
      needC(); codeR(await call("tripPaymentIntent", staff(), { bookingId: B("b9").id }), "STATE_CONFLICT", "b9", "DEPARTURE_CANCELLED");
      ok(!tags(await call("tripPaymentIntent", staff(), { bookingId: B("q2").id })).includes("DEPARTURE_CANCELLED"), "q2 โดนรั้ว");
    });
    await st("NM-5", "[บริการ] สลิปบนการจองที่ไม่มีคำขอเปิด (c1 · dC2 แถวผล REFUND แล้วโอนคืนเสร็จ) ⇒ รับไม่ได้เกินยอด (paid ≤ payable ของเดิม) · ค่าคงที่เงิน", async () => {
      needFix(); const c1 = B("c1"); const r = await flaggedOf(c1); ok(r.id, "RF-7 ไม่ผ่าน"); V(await execute(c1, r.id), "execute c1");
      ok((await pay(c1, 1_000, { now: addMs(NOW, 3 * DAY) })).ok === false, "รับเงินบนการจองที่คืนแล้ว"); eq(await moneyInv(c1.id), [], "c1");
    });
    // ORACLE-EDIT T1.6 รอบ 3 (ข้อเบี่ยง 3 6 ของผู้สร้าง): สองคนกดพร้อมกัน · expectedVersion เก่า · สลิปหลังยกเลิกขณะมีคำขอเปิด (ล้มต้องไม่เสียของ)
    await st("NM-6", "[บริการ] สองคนกดทางออกการจองเดียวกันพร้อมกัน ×4 รอบ (OWNER ∥ wild REFUND บนการจองจ่ายแล้ว · OWNER ∥ cxl NO_MONEY บนการจองยังไม่จ่าย) ⇒ สำเร็จ 1 อีกฝ่าย STATE_CONFLICT (ไม่ THROW) · คำขอมีป้าย 1 ใบ · แถวผลเดียว · ก่อนนั้น expectedVersion −1 / +5 ⇒ STATE_CONFLICT ไม่เขียน", async () => {
      needFix(); const bad: string[] = [];
      for (let i = 0; i < 4; i++) {
        const m = await mkMini(`CR${i}`, { date: `2027-07-${String(1 + i).padStart(2, "0")}` }); V(await cancelSvc("oa", m.dep, { confirm: 2 }), `ยกเลิก CR${i}`); const P0 = m.paid as Bk, U0 = m.unpaid as Bk;
        if (i === 0) { const v = num((await bk(P0.id)).version); for (const vv of [v - 1, v + 5]) { const r = await resolveSvc("oa", P0, "REFUND", { version: vv }); if (!(r.ok === false && r.code === "STATE_CONFLICT")) bad.push(`version ${vv - v}: ${fmt(r).slice(0, 80)}`); } if ((await reqs(P0.id)).length || (await outOf(P0)).choice !== "PENDING") bad.push("version เก่าเขียน"); }
        for (const [b, c, t2] of [[P0, "REFUND", "wild"], [U0, "NO_MONEY", "cxl"]] as const) {
          const v = num((await bk(b.id)).version); const rs = await Promise.all([resolveSvc("oa", b, c, { version: v }), resolveSvc(t2, b, c, { version: v })]);
          const okN = rs.filter((r) => r.ok === true).length, sc = rs.filter((r) => r.ok === false && r.code === "STATE_CONFLICT").length;
          if (okN !== 1 || sc !== 1) bad.push(`#${i} ${c}: ${fmt(rs).slice(0, 140)}`);
          if ((await q(`SELECT 1 FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1`, [b.id])).length !== 1 || (await outOf(b)).choice !== c) bad.push(`#${i} ${c} แถวผล ${(await outOf(b)).choice}`);
        }
        const fr = await q(`SELECT 1 FROM "TripRefundRequest" WHERE "bookingId" = $1 AND computed->>'path' = 'DEPARTURE_CANCEL'`, [P0.id]); if (fr.length !== 1) bad.push(`#${i} คำขอมีป้าย ${fr.length}`);
        try { await seatInv(m.dep, `CR${i}`); } catch (e) { bad.push(errMsg(e)); }
      }
      ok(bad.length === 0, bad.slice(0, 6).join(" · "));
    });
    await st("NM-7", "[บริการ] N13 สลิปหลังยกเลิกขณะมีคำขอมีป้ายเปิด (รอบเล็ก SL · มัดจำ 30%): สลิปที่ล้ม (เกินยอดค้าง) ⇒ ok:false · คำขอเดิมยัง APPROVED เปิดใบเดียว แถวผลชี้ใบเดิม paid เดิม (ย้อนครบ) · สลิป 50,000 ⇒ เปิดใบเดียว = ใบใหม่ ยอดมัดจำ + 50,000 สถานะ QUOTED (F1) · ใบเดิม WITHDRAWN · ส่งซ้ำคีย์เดิม ⇒ ไม่มีคำขอเพิ่ม · ค่าคงที่เงิน", async () => {
      needFix(); await mkDep("SL", "2027-07-10"); const b = await mkBk("SLp", "SL"); const dep0 = num((await dues(b.id))[0]?.amountSatang); await payOk(b, dep0);
      V(await cancelSvc("oa", D("SL"), { confirm: 1 }), "ยกเลิก SL"); V(await resolveSvc("oa", b, "REFUND"), "REFUND"); const r1 = await flaggedOf(b); const bad: string[] = [];
      const openOf = async () => q<Rec>(`SELECT id, status, "amountSatang" FROM "TripRefundRequest" WHERE "bookingId" = $1 AND status = ANY($2::text[])`, [b.id, OPEN_REQ]);
      const p0 = num((await bk(b.id)).paidSatang); const over = b.payable - p0 + 1;
      const f1 = await pay(b, over, { now: addMs(NOW, HOUR) }); if (f1.ok === true) bad.push(`สลิปเกินยอดรับได้ ${fmt(f1)}`);
      const o1 = await openOf(); if (o1.length !== 1 || o1[0]?.id !== r1.id || o1[0]?.status !== "APPROVED" || num((await bk(b.id)).paidSatang) !== p0 || (await outOf(b)).refundRequestId !== r1.id) bad.push(`หลังสลิปล้ม ${fmt(o1)} paid ${(await bk(b.id)).paidSatang}`);
      const key = `sl${hex(6)}`; V(await pay(b, SLIP_B11, { now: addMs(NOW, 2 * HOUR), key }), "สลิป 50,000");
      const o2 = await openOf(); if (o2.length !== 1 || o2[0]?.id === r1.id || num(o2[0]?.amountSatang) !== dep0 + SLIP_B11 || o2[0]?.status !== "QUOTED" /* ORACLE-EDIT T1.6 รอบ 4 (F1) */ || (await reqRow(String(r1.id))).status !== "WITHDRAWN" || (await outOf(b)).refundRequestId !== o2[0]?.id) bad.push(`หลังสลิป ${fmt(o2)} เดิม ${(await reqRow(String(r1.id))).status}`);
      const n2 = (await reqs(b.id)).length; const rp = await pay(b, SLIP_B11, { now: addMs(NOW, 2 * HOUR), key }); if (rp.ok !== true) bad.push(`ส่งซ้ำ ${fmt(rp)}`);
      if ((await reqs(b.id)).length !== n2 || (await openOf()).length !== 1 || num((await bk(b.id)).paidSatang) !== p0 + SLIP_B11) bad.push("ส่งซ้ำแล้วคำขอ/เงินเพิ่ม");
      eq([bad, await moneyInv(b.id)], [[], []], "สลิป");
    });
    // ORACLE-EDIT T1.6 รอบ 4 (F1 F2) — รอบบนเส้นเวลาจริง (action ใช้นาฬิกาจริง)
    await st("NM-8", "[action+บริการ] F1(ก) ตามที่สร้าง (มติรอบ 5): บนรอบที่ร้านยกเลิก ผู้มีแต่ trips.payment.record (recordTripPaymentAction): เงินสด / บัตร ⇒ STATE_CONFLICT DEPARTURE_CANCELLED_SLIP_ONLY แม้มีเลขอ้างอิง · พร้อมเพย์/โอนไม่มีเลขอ้างอิง (ไม่ส่ง หรือช่องว่าง) ⇒ ปฏิเสธเช่นกัน · พร้อมเพย์/โอนมีเลขอ้างอิง ⇒ รับได้ · บริการ: เงินสดปฏิเสธ · พร้อมเพย์มีเลขอ้างอิงรับได้ · ที่ปฏิเสธไม่เขียนอะไร", async () => { // ORACLE-EDIT T1.6 รอบ 5
      needFix(); const M = await mkRealMini("SO", [{ k: "a", pay: "deposit" }]); const b = M.a as Bk; const bad: string[] = [];
      const p0 = num((await bk(b.id)).paidSatang), e0 = (await evs(b.id)).length; const slipOnly = (r: Rec) => r.ok === false && tags(r).includes("STATE_CONFLICT") && tags(r).includes("DEPARTURE_CANCELLED_SLIP_ONLY");
      for (const [t, ref] of [["CASH", "REF123"], ["CARD", "REF123"], ["CASH", null], ["PROMPTPAY", null], ["TRANSFER", null], ["PROMPTPAY", "   "], ["TRANSFER", ""]] as const) { const r = await actPay("pay", b, 10_000, t, undefined, ref); if (!(slipOnly(r) || (ref === "" && r.ok === false && r.code === "VALIDATION" /* ORACLE-EDIT T1.6 รอบ 5: ช่องว่างล้วนถูก schema ของ reference ปฏิเสธก่อน = ปฏิเสธเหมือนกัน */))) bad.push(`action ${t} ref=${fmt(ref)}: ${fmt(r).slice(0, 100)}`); }
      const sv = await pay(b, 10_000, { now: new Date(), tender: "CASH", reference: "REF123" }); if (!slipOnly(sv)) bad.push(`บริการ CASH: ${fmt(sv).slice(0, 100)}`);
      if (num((await bk(b.id)).paidSatang) !== p0 || (await evs(b.id)).length !== e0) bad.push(`ที่ปฏิเสธเขียน: paid ${(await bk(b.id)).paidSatang} แถว ${(await evs(b.id)).length}`);
      const s1 = await pay(b, 10_000, { now: new Date() }); if (s1.ok !== true) bad.push(`บริการ PROMPTPAY + เลขอ้างอิง: ${fmt(s1).slice(0, 100)}`);
      const a1 = await actPay("pay", b, 10_000, "TRANSFER"); if (a1.ok !== true) bad.push(`action TRANSFER + เลขอ้างอิง: ${fmt(a1).slice(0, 100)}`);
      const a2 = await actPay("pay", b, 10_000, "PROMPTPAY"); if (a2.ok !== true) bad.push(`action PROMPTPAY + เลขอ้างอิง: ${fmt(a2).slice(0, 100)}`);
      if (num((await bk(b.id)).paidSatang) !== p0 + 30_000) bad.push(`รับได้ ${num((await bk(b.id)).paidSatang) - p0} (ต้อง 30,000)`);
      ok(bad.length === 0, bad.join(" · ")); eq(await moneyInv(b.id), [], "ค่าคงที่เงิน");
    });
    await st("NM-9", "[action+บริการ] F1(ข): ใบรับหลังเวลาแถวผล ⇒ คำขอคืนเต็มไม่อนุมัติให้เอง — (1) มีคำขอติดป้าย APPROVED แล้ว pay สลิป ⇒ เปิดใบเดียว QUOTED ยอดใหม่เต็ม (2) ไม่มีคำขอ pay สลิปแล้ว resolve REFUND ⇒ QUOTED · ผู้ไม่มี refund.approve (req) อนุมัติไม่ได้ (FORBIDDEN) · ปรับยอดไม่ได้ · ผู้มี refund.approve (sta) อนุมัติ ⇒ APPROVED เต็ม 100% · execute บน QUOTED ⇒ ไม่อนุมัติ · สลิปซ้ำบน QUOTED ⇒ ยื่นใหม่ยัง QUOTED · ตัวควบคุม: ไม่มีใบรับหลังยกเลิก ⇒ อนุมัติให้เอง", async () => {
      needFix(); const M = await mkRealMini("PQ", [{ k: "a", pay: "deposit" }, { k: "b", pay: "deposit" }, { k: "c", pay: "full" }]); const A = M.a as Bk, Bb = M.b as Bk, C = M.c as Bk; const bad: string[] = [];
      const pre = new Date(Date.now() - 12 * HOUR);
      V(await resolveSvc("oa", A, "REFUND", { now: pre }), "REFUND a ก่อนรับเงิน"); V(await resolveSvc("oa", C, "REFUND", { now: pre }), "REFUND c (ตัวควบคุม)");
      if ((await flaggedOf(A)).status !== "APPROVED" || (await flaggedOf(C)).status !== "APPROVED") bad.push(`ตัวควบคุม: ${(await flaggedOf(A)).status}/${(await flaggedOf(C)).status} (ไม่มีใบรับหลังยกเลิก ⇒ ต้อง APPROVED)`);
      V(await actPay("pay", A, 50_000, "PROMPTPAY"), "สลิป a"); const oa1 = await openMarked(A); const paidA = num((await bk(A.id)).paidSatang);
      if (oa1.length !== 1 || oa1[0]?.status !== "QUOTED" || num(oa1[0]?.amountSatang) !== paidA) bad.push(`(1) เปิด ${fmt(oa1.map((x) => [x.status, x.amountSatang]))} ต้อง QUOTED ${paidA} ใบเดียว`);
      V(await actPay("pay", Bb, 50_000, "PROMPTPAY"), "สลิป b"); if ((await reqs(Bb.id)).length) bad.push("(2) รับเงินแล้วเกิดคำขอเอง");
      V(await resolveSvc("oa", Bb, "REFUND", { now: new Date() }), "REFUND b หลังรับเงิน"); const rb = await flaggedOf(Bb); const paidB = num((await bk(Bb.id)).paidSatang);
      if (rb.status !== "QUOTED" || num(rb.amountSatang) !== paidB || asRec(rb.computed)?.fullRefund !== true) bad.push(`(2) resolve ${fmt([rb.status, rb.amountSatang, asRec(rb.computed)?.fullRefund])}`);
      const xq = await execute(Bb, rb.id, { now: new Date() }); if (xq.ok === true || (await reqRow(String(rb.id))).status !== "QUOTED") bad.push(`execute บน QUOTED: ${fmt(xq).slice(0, 80)} → ${(await reqRow(String(rb.id))).status}`);
      V(await actPay("pay", Bb, 10_000, "PROMPTPAY"), "สลิปซ้ำ b"); const ob2 = await openMarked(Bb); if (ob2.length !== 1 || ob2[0]?.status !== "QUOTED" || num(ob2[0]?.amountSatang) !== paidB + 10_000) bad.push(`สลิปซ้ำ ${fmt(ob2.map((x) => [x.status, x.amountSatang]))}`);
      const qa1 = String(oa1[0]?.id ?? "");
      const nr = await actDecide("req", qa1); if (!(nr.ok !== true && (nr.code === "FORBIDDEN" || /forbidden|ไม่มีสิทธิ์/i.test(String(nr.e ?? ""))))) bad.push(`req อนุมัติได้ ${fmt(nr).slice(0, 80)}`);
      const dl = await actDecide("sta", qa1, -1); if (!(dl.ok === false && tags(dl).includes("DEPARTURE_CANCEL_FULL_REFUND"))) bad.push(`ปรับยอด ${fmt(dl).slice(0, 80)}`);
      V(await actDecide("sta", qa1), "sta อนุมัติ"); const ra = await reqRow(qa1); if (ra.status !== "APPROVED" || num(ra.amountSatang) !== paidA || num(asRec(ra.computed)?.refundBp) !== 10_000) bad.push(`หลังอนุมัติ ${fmt([ra.status, ra.amountSatang])}`);
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("NM-10", "[บริการ] F2: การยื่นใหม่หลังรับเงิน (มีคำขอติดป้ายเปิด) เขียน audit trips.booking.cancel_choice +1 และ outbox trips.booking.cancel_choice_made +1 (คีย์ใหม่ ไม่ถูกกลืนเป็นซ้ำ) ที่ payload.refundRequestId = คำขอใหม่ · ยอดใหม่อยู่ที่คำขอที่ payload ชี้ (ORACLE-EDIT T1.6 รอบ 5: payload ไม่มีช่องยอด — §8 / F2 ระบุแค่ refundRequestId)", async () => {
      needFix(); const M = await mkRealMini("RE", [{ k: "a", pay: "deposit" }]); const b = M.a as Bk;
      V(await resolveSvc("oa", b, "REFUND", { now: new Date(Date.now() - 12 * HOUR) }), "REFUND"); const a0 = (await choiceAudits(b)).length, e0 = await choiceMade(b);
      V(await pay(b, 30_000, { now: new Date() }), "สลิป"); const nw = (await openMarked(b))[0]; ok(nw, "ไม่มีคำขอเปิดหลังรับเงิน");
      const e1 = await choiceMade(b); const last = asRec(e1[e1.length - 1]?.payload) ?? {};
      eq([(await choiceAudits(b)).length - a0, e1.length - e0.length, new Set(e1.map((e) => e.idempotencyKey)).size === e1.length, last.refundRequestId, num((await reqRow(String(last.refundRequestId ?? ""))).amountSatang)], [1, 1, true, nw?.id, num((await bk(b.id)).paidSatang)], "audit/อีเวนต์");
    });
    await st("NM-11", "[บริการ] H7: เงินที่เข้ากิ่ง \"รอบที่ร้านยกเลิก\" นับเป็นหลังยกเลิกเสมอ — ยกเลิก ณ NOW แล้ว recordTripPayment ด้วยนาฬิกาคำขอ NOW − 1 นาที (พร้อมเพย์ + เลขอ้างอิง): (1) ไม่มีคำขอ ⇒ resolve REFUND ⇒ QUOTED (2) มีคำขอติดป้าย APPROVED ⇒ ยื่นใหม่ ⇒ QUOTED (ไม่อนุมัติให้เอง)", async () => { // ORACLE-EDIT T1.6 รอบ 6
      needFix(); await mkDep("H7", "2027-07-15"); const x = await mkBk("H7x", "H7"), y = await mkBk("H7y", "H7"); for (const b of [x, y]) await payOk(b, num((await dues(b.id))[0]?.amountSatang));
      V(await cancelSvc("oa", D("H7"), { confirm: 2 }), "ยกเลิก H7"); V(await resolveSvc("oa", y, "REFUND", { now: addMs(NOW, 60_000) }), "REFUND y ก่อนรับเงิน"); const bad: string[] = [];
      if ((await flaggedOf(y)).status !== "APPROVED") bad.push(`ตัวควบคุม y ${(await flaggedOf(y)).status}`);
      for (const b of [x, y]) V(await pay(b, 20_000, { now: addMs(NOW, -60_000) }), `สลิปนาฬิกาเก่า ${b.key}`);
      const oy = await openMarked(y); if (oy.length !== 1 || oy[0]?.status !== "QUOTED") bad.push(`(2) ${fmt(oy.map((r) => r.status))} ต้อง QUOTED ใบเดียว`);
      V(await resolveSvc("oa", x, "REFUND", { now: addMs(NOW, HOUR) }), "REFUND x"); if ((await flaggedOf(x)).status !== "QUOTED") bad.push(`(1) ${(await flaggedOf(x)).status} ต้อง QUOTED`);
      ok(bad.length === 0, bad.join(" · "));
    });
  });

  // ═══════════════ MV. ย้ายรอบแบบลูกผสม (T1.6a2 · ใบ §4.2 §5.2 [a2] · มติรอบ a2-1 A1–A10) ═══════════════
  // ORACLE-EDIT T1.6a2 (ผู้เขียนข้อสอบ · 2 ธ.ค. 2569): รวมร่าง scripts/qc-trips-t1.6a2.draft.txt เข้าที่นี่ตามมติ A10 (ลบร่างแล้ว) · ลำดับรัน: หลัง NM ก่อน RC (RC ปรับตาม b1/b9 ที่ย้าย) · MV-25 หลัง RC
  // สัญญาที่ข้อสอบตรึง (จากใบ+มติ · ที่ใบไม่ระบุชื่อ ⇒ ตรวจที่ผลในฐาน):
  //   resolveCancelledBooking(ctx, { unitId, bookingId, expectedVersion, choice: "MOVE", targetDepartureId, consent: { channel, at (ISO ≤ now), note (3–300), evidenceRef? }, balanceDueAt? (ISO), reason?, idempotencyKey }, { now })
  //   ผลสำเร็จ { ok:true, value:{ choice:"MOVE", … } } (value มี id รอบใหม่ + version ใหม่ — ชื่อช่องไม่ตรึง) · ผลพลาด { ok:false, code, details:{ reason } }
  //   รหัส: MOVE_TARGET_INVALID (code หรือ reason) · ที่ไม่พอ ⇒ MOVE_TARGET_INVALID|SOLD_OUT · CONSENT_NOTE_PII · REFUND_IN_PROGRESS · CHOICE_ALREADY_MADE · IDEMPOTENCY_CONFLICT · STATE_CONFLICT · FORBIDDEN AGENCY_NOT_ENABLED · VALIDATION
  //   ไม่สร้าง a2 ⇒ บริการตอบ VALIDATION MOVE_NOT_AVAILABLE_YET ⇒ ข้อ MV แดงแบบ "ยังไม่สร้าง (a2)" (JSON_SUMMARY.notBuilt) · แดงอื่น = ข้อสอบ/ฟิกซ์เจอร์/โค้ดผิดจริง
  const MV_NOTE = "ลูกค้ายินยอมย้ายวันทางโทรศัพท์ ทดสอบ MV";
  // ORACLE-EDIT รอบ 3 (มติ D3 · ข้ออ้างผู้สร้างจริง): consent.at ต้องอยู่ระหว่างเวลาที่ร้านยกเลิกรอบต้นทาง (รอบในกลุ่มนี้ยกเลิก ณ NOW) กับ now ของการย้าย
  //   ⇒ การย้ายเริ่มต้น ณ MVNOW = NOW + 30 นาที · consent.at = now − 10 นาที (เดิม now − 1 ชม. ⇒ ก่อนเวลายกเลิก)
  const MVNOW = addMs(NOW, 30 * 60_000);
  const consentOf = (now: Date, o: Rec = {}): Rec => ({ channel: "PHONE", at: addMs(now, -10 * 60_000).toISOString(), note: MV_NOTE, ...o });
  const notYet = (r: Rec) => tags(r).includes("MOVE_NOT_AVAILABLE_YET");
  const nb = (why: string): never => { throw new NotBuilt(why); };
  let A2_BUILT = false;
  const moveSvc = async (tag: string, b: Bk, target: string | null, o: { consent?: Rec | null; balanceDueAt?: string; key?: string; now?: Date; version?: number; reason?: string; unit?: string } = {}): Promise<Rec> => {
    const now = o.now ?? MVNOW;
    return call("resolveCancelledBooking", tc(tag), { unitId: o.unit ?? b.unit, bookingId: b.id, expectedVersion: o.version ?? num((await bk(b.id)).version), choice: "MOVE",
      ...(target ? { targetDepartureId: target } : {}), ...(o.consent === null ? {} : { consent: o.consent ?? consentOf(now) }), ...(o.balanceDueAt ? { balanceDueAt: o.balanceDueAt } : {}), ...(o.reason ? { reason: o.reason } : {}),
      idempotencyKey: o.key ?? `mv${hex(6)}` }, { now });
  };
  /** ทางย้ายที่ต้องสำเร็จ: a2 ยังไม่สร้าง (ตัวตรวจด้านล่าง) ⇒ ล้มทุกแบบเป็น notBuilt (เช่น a1 ตอบ MOVE_NOT_AVAILABLE_YET หรือ schema strict ของ a1 ปฏิเสธช่อง balanceDueAt) */
  const mvOk = (r: Rec, what: string): Rec => { if (notYet(r) || (!A2_BUILT && r.ok !== true)) nb(`${what}: บริการตอบ ${fmt(r).slice(0, 120)}`); ok(r.ok === true, `${what}: ${fmt(r)}`); return asRec(r.value) ?? r; };
  const mvNo = (r: Rec, what: string, codes?: string[]) => { if (notYet(r)) nb(`${what}: บริการตอบ MOVE_NOT_AVAILABLE_YET`); ok(r.ok === false && (!codes || codes.some((c) => tags(r).includes(c))), `${what}: ต้อง ${codes ? codes.join("|") : "ok:false"} ได้ ${fmt(r)}`); };
  const needMoved = (cond: unknown, why: string) => { if (!cond) { if (!A2_BUILT) nb(why); throw new AssertFail(why); } };
  const depInfo = async (id: string) => (await q<{ ld: string; s: Date; sold: number; reserved: number; status: string }>(`SELECT to_char("localDate", 'YYYY-MM-DD') AS ld, "startsAt" AS s, sold, reserved, status FROM "TripDeparture" WHERE id = $1`, [id]))[0];
  const travelDateOf = async (bid: string) => (await q<{ td: string | null }>(`SELECT to_char("travelDate", 'YYYY-MM-DD') AS td FROM "TripBooking" WHERE id = $1`, [bid]))[0]?.td ?? null;
  const seatsOf = async (bid: string) => (await q<{ n: number }>(`SELECT COALESCE(sum(qty),0)::int AS n FROM "TripBookingItem" WHERE "bookingId" = $1 AND active AND kind IN ('SEAT','BERTH')`, [bid]))[0]?.n ?? 0;
  /** ภาพรวมทุกอย่างที่การย้ายเขียน (ใช้ตรวจ "ไม่เขียนอะไร") */
  const stateOf = async (b: Bk, deps: string[]): Promise<string> => {
    const row = await bk(b.id);
    const it = await q(`SELECT id, "departureId", active FROM "TripBookingItem" WHERE "bookingId" = $1 ORDER BY id`, [b.id]);
    const du = await q(`SELECT seq, "dueAt", status, "paidSatang" FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq, id`, [b.id]);
    const oc = await q(`SELECT "departureId", choice, consent, "refundRequestId" FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [b.id]);
    const dp = await q(`SELECT id, sold, held, reserved, version, status FROM "TripDeparture" WHERE id = ANY($1::text[]) ORDER BY id`, [deps]);
    const n = await q(`SELECT (SELECT count(*)::int FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2) AS a, (SELECT count(*)::int FROM "OutboxEvent" WHERE "tenantId" = $1 AND payload->>'bookingId' = $2) AS o,
      (SELECT count(*)::int FROM "TripMoneyEvent" WHERE "bookingId" = $2) AS m, (SELECT count(*)::int FROM "TripRefundRequest" WHERE "bookingId" = $2) AS r`, [b.tenant, b.id]);
    return JSON.stringify([row.version, row.departureId, row.status, row.paidSatang, row.refundedSatang, row.policySnapshot, await travelDateOf(b.id), it, du, oc, dp, n]);
  };
  type Pre = { snap: Rec; row: Rec; dues: Rec[]; ev: number; qty: number; srcSold: number; tgtSold: number; changed: number; td: string | null };
  const preOf = async (b: Bk, src: string, tgt: string): Promise<Pre> => {
    const row = await bk(b.id);
    return { snap: asRec(row.policySnapshot) ?? {}, row, dues: await dues(b.id), ev: (await evs(b.id)).length, qty: await seatsOf(b.id), srcSold: num((await depRow(src)).sold), tgtSold: num((await depRow(tgt)).sold),
      changed: (await outbox("trips.booking.changed", b.tenant)).filter((e) => asRec(e.payload)?.bookingId === b.id).length, td: await travelDateOf(b.id) };
  };
  const KEEP_KEYS = ["at", "quote", "policy", "lines", "totals", "booker", "cancelLadder", "cancelMinimumLadder", "shopCancelRefundBpByReason", "tax", "currency", "promo", "providers", "commission", "deckPlanVersionId", "flags"];
  /** ผลของการย้ายที่ถูกต้อง (N6 · A1 · A7): ปัญหาที่พบ (ว่าง = ผ่าน) */
  const movedProblems = async (b: Bk, src: string, tgt: string, pre: Pre): Promise<string[]> => {
    const bad: string[] = []; const row = await bk(b.id); const snap = asRec(row.policySnapshot) ?? {}; const t = await depInfo(tgt);
    if (row.departureId !== tgt) bad.push(`departureId ${row.departureId}`);
    if ((await travelDateOf(b.id)) !== t?.ld) bad.push(`travelDate ${await travelDateOf(b.id)} ≠ ${t?.ld}`);
    if (row.status !== pre.row.status || num(row.paidSatang) !== num(pre.row.paidSatang) || num(row.refundedSatang) !== num(pre.row.refundedSatang)) bad.push(`สถานะ/เงิน ${row.status} ${row.paidSatang}/${row.refundedSatang}`);
    if (!(num(row.version) > num(pre.row.version))) bad.push(`version ไม่ขยับ ${row.version}`);
    const items = await q<Rec>(`SELECT "departureId" FROM "TripBookingItem" WHERE "bookingId" = $1 AND "departureId" IS NOT NULL AND active`, [b.id]); // ORACLE-EDIT รอบ 3: เฉพาะแถว active (§4.2 "active เดิม" · แถวที่ปิดจากการเปลี่ยนรอบก่อนหน้าเป็นประวัติ — พบใน MV-29) if (!items.length || items.some((i) => i.departureId !== tgt)) bad.push(`TripBookingItem.departureId ${fmt(items.map((i) => i.departureId === tgt))}`);
    if ((await evs(b.id)).length !== pre.ev) bad.push("มี TripMoneyEvent ใหม่");
    const tr = asRec(snap.travel) ?? {}, tr0 = asRec(pre.snap.travel) ?? {};
    if (tr.localDate !== t?.ld || isoOf(tr.startsAt) !== isoOf(t?.s) || tr.tz !== tr0.tz) bad.push(`snapshot.travel ${fmt(tr)}`);
    const rf = asRec(snap.refs) ?? {}, rf0 = asRec(pre.snap.refs) ?? {}; if (rf.slotId !== tgt || !isDeepStrictEqual({ ...rf, slotId: null }, { ...rf0, slotId: null })) bad.push(`snapshot.refs ${fmt(rf)}`);
    for (const k of KEEP_KEYS) if (!isDeepStrictEqual(snap[k], pre.snap[k])) bad.push(`snapshot.${k} เปลี่ยน`);
    const sch = asArr(snap.paymentSchedule), sch0 = asArr(pre.snap.paymentSchedule);
    if (sch.length !== sch0.length || sch.some((x, i) => num(x.amountSatang) !== num(sch0[i]?.amountSatang) || x.kind !== sch0[i]?.kind)) bad.push("ตารางงวดใน snapshot: จำนวน/ยอดเปลี่ยน");
    const du = await dues(b.id);
    if (du.length !== pre.dues.length || du.some((d, i) => num(d.amountSatang) !== num(pre.dues[i]?.amountSatang) || num(d.paidSatang) !== num(pre.dues[i]?.paidSatang))) bad.push("งวด: จำนวน/ยอดเปลี่ยน");
    // ORACLE-EDIT รอบ 3 (มติ D5): จับคู่งวดในตาราง (ที่ไม่ CANCELLED · เรียง seq) กับ paymentSchedule (เรียง seq) ตามลำดับ — seq ของตารางอาจต่อจากของเดิมหลังเปลี่ยนการจอง
    const act = du.filter((d) => d.status !== "CANCELLED").sort((a, b2) => num(a.seq) - num(b2.seq)), schS = [...sch].sort((a, b2) => num(a.seq) - num(b2.seq)), sch0S = [...sch0].sort((a, b2) => num(a.seq) - num(b2.seq));
    if (act.length !== schS.length) bad.push(`งวดที่ใช้งาน ${act.length} ≠ snapshot ${schS.length}`);
    for (const [i, d] of act.entries()) {
      const s1 = schS[i], s0 = sch0S[i]; const t1 = new Date(String(s1?.dueAt)).getTime(), tr0 = new Date(d.dueAt as string).getTime();
      if (!s1 || num(s1.amountSatang) !== num(d.amountSatang)) bad.push(`D5 งวด ${d.seq}: ยอดไม่ตรง snapshot ลำดับ ${i}`);
      if (d.status === "PAID") { // มติ C2: งวดที่จ่ายครบแล้ว วันครบคงเดิมทั้งในตารางงวดและ snapshot
        const d0 = pre.dues.find((x) => x.id === d.id);
        if (d0?.status === "PAID" && (isoOf(d0.dueAt) !== isoOf(d.dueAt) || !s0 || new Date(String(s0.dueAt)).getTime() !== t1 || t1 !== tr0)) bad.push(`C2 งวด PAID ${d.seq}: ตาราง ${isoOf(d0.dueAt)}→${isoOf(d.dueAt)} snapshot ${s0?.dueAt}→${s1?.dueAt}`);
        continue; }
      if (!s1 || t1 !== tr0) bad.push(`A1 งวด ${d.seq}: snapshot ${s1?.dueAt} ≠ ตาราง ${isoOf(d.dueAt)}`);
      if (!["OPEN", "PARTLY_PAID"].includes(String(d.status))) bad.push(`งวด ${d.seq} สถานะ ${d.status}`);
    }
    const s = await depRow(src), g = await depRow(tgt); if (num(s.sold) !== pre.srcSold - pre.qty || num(g.sold) !== pre.tgtSold + pre.qty) bad.push(`ที่นั่ง ต้นทาง ${pre.srcSold}→${s.sold} ปลายทาง ${pre.tgtSold}→${g.sold} (qty ${pre.qty})`);
    const oc = (await q<Rec>(`SELECT * FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND "bookingId" = $2`, [src, b.id]))[0] ?? {};
    const cs = asRec(oc.consent) ?? {}; if (oc.choice !== "MOVED" || oc.by !== "STAFF" || !cs.channel || !cs.at || oc.refundRequestId !== null) bad.push(`แถวผล ${fmt([oc.choice, oc.by, cs, oc.refundRequestId])}`);
    if ((await outbox("trips.booking.changed", b.tenant)).filter((e) => asRec(e.payload)?.bookingId === b.id).length <= pre.changed) bad.push("ไม่มี trips.booking.changed (A8)");
    try { await seatInv(src, "ต้นทาง"); await seatInv(tgt, "ปลายทาง"); } catch (e) { bad.push(errMsg(e)); }
    for (const m of await moneyInv(b.id)) bad.push(m);
    return bad;
  };
  const vmChoice = async (b: Bk, now: Date): Promise<unknown> => { const r = await call("loadBookingDetailVM", tc(ownerOfUnit(b.unit)), { unitId: b.unit, bookingId: b.id }, { now }); ok(r.ok === true, `loadBookingDetailVM: ${fmt(r)}`); return asRec(r.vm)?.cancelChoice ?? null; };
  const movedOfC = async () => new Set((await outRows(D("C"))).filter((r) => r.choice === "MOVED").map((r) => String(r.bookingId)));
  const deepHas = (v: unknown, x: unknown): boolean => v === x || (typeof v === "object" && v !== null && Object.values(v as Rec).some((y) => deepHas(y, x)));
  const hex64 = (s: string) => new Set(s.match(/\b[0-9a-f]{64}\b/g) ?? []).size;
  const MVACT = await tryImport("@/lib/modules/trips/cancel-departure-actions");
  const SNAPM = await tryImport("@/lib/modules/trips/snapshot");
  const PDPAM = await tryImport("@/lib/modules/trips/pdpa");
  const mvForm = (o: Record<string, string | number>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, String(v)); return f; };
  const fieldsOf = (frag: string): Record<string, string> => { const o = inputsOf(frag); for (const m of frag.matchAll(/<textarea\b[^>]*\sname="([^"]*)"[^>]*>([\s\S]*?)<\/textarea>/g)) o[m[1] ?? ""] = decode(m[2] ?? ""); return o; };
  const choicesOf = (frag: string, name: string): string[] => {
    const sel = new RegExp(`<select\\b[^>]*\\sname="${name}"[^>]*>([\\s\\S]*?)</select>`).exec(frag);
    const fromSel = sel ? [...(sel[1] ?? "").matchAll(/<option\b[^>]*\svalue="([^"]*)"/g)].map((x) => decode(x[1] ?? "")) : [];
    const fromInp = [...frag.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]).filter((t) => t.includes(`name="${name}"`)).map((t) => decode(/\svalue="([^"]*)"/.exec(t)?.[1] ?? ""));
    return [...fromSel, ...fromInp].filter(Boolean);
  };
  const MVB: Record<string, Bk> = {};
  let mvFixErr = "", dTsold0 = 0, OPT2 = "";
  const needMV = () => { needC(); ok(!mvFixErr, `ฟิกซ์เจอร์ MV ไม่สำเร็จ: ${mvFixErr}`); };
  const MB = (k: string): Bk => { const b = MVB[k] ?? BK[k]; if (!b) throw new AssertFail(`ไม่มีการจอง MV ${k} (${mvFixErr || "ยังไม่สร้าง"})`); return b; };
  await gated("MV", "ย้ายรอบแบบลูกผสม + consent (T1.6a2 · §4.2 §5.2 · มติ A1–A10)", async () => {
    // ── ฟิกซ์เจอร์ MV (ผ่านบริการจริง · "แถวตรง" เฉพาะที่ระบุ) ──
    try {
      needC();
      const DV = "trips.departure.view", BV = "trips.booking.view";
      await mkUser("edt", tA, "STAFF", [uA], [DV, BV, "trips.booking.edit"]); await mkUser("mvuse", tA, "STAFF", [uA], []); await mkUser("mvview", tA, "STAFF", [uA], []);
      const lv = LEVELS.mod?.setStaffLevels; ok(typeof lv === "function", "ไม่มี setStaffLevels");
      const ctxL = { tenantId: tA, actorUserId: U.oa?.userId, membership: { role: "OWNER", unitAccess: ["*"], permissions: {} } };
      for (const [t, l] of [["mvuse", "USE"], ["mvview", "VIEW"]] as const) { const r = asRec(await (lv as AnyFn)(ctxL, U[t]?.membershipId, { levels: { trips: l } })) ?? {}; ok(r.ok !== false, `setStaffLevels ${t}: ${fmt(r)}`); }
      await mkProd("PR3", tA, uA); await setV(tA, "oa", [{ key: "trips.cancel.shopCancelOptions", scope: "PRODUCT", scopeId: PRD.PR3?.id, value: { options: ["REFUND_100"], autoRefundAfterDays: 2 } }]);
      OPT2 = await insertRow("TripOption", { id: rid("o2"), tenantId: tA, unitId: uA, productId: PRD.PR?.id, name: JSON.stringify({ th: "เรือส่วนตัว", en: "Private" }), durationMin: 480, sortOrder: 2, active: true, updatedAt: new Date() });
      const paidBk = async (k: string, dep: string, o: { prod?: string; a?: number } = {}) => { const b = await mkBk(k, dep, o); await payOk(b, b.payable); MVB[k] = b; return b; };
      const depBk = async (k: string, dep: string, o: { prod?: string; a?: number } = {}) => { const b = await mkBk(k, dep, o); await payOk(b, num((await dues(b.id))[0]?.amountSatang)); MVB[k] = b; return b; };
      const agentRow = async (b: Bk) => pool.query(`UPDATE "TripBooking" SET "collectMode" = 'AGENT', "agentAccountId" = $2, "contactRoute" = 'VIA_AGENT' WHERE id = $1`, [b.id, `t16-agent-${STAMP}`]); // แถวตรง (A1.4)
      dTsold0 = num((await depRow(D("T"))).sold);
      // N: ปลายทางทุกสภาพ (A8 · §4.2)
      await mkDep("N", "2027-05-10"); await paidBk("Np1", "N"); await paidBk("Np2", "N");
      await mkDep("Ngood", "2027-05-12", { cap: 3 }); await paidBk("Ng1", "Ngood");
      await insertRow("TripPrice", { id: rid("prN"), tenantId: tA, unitId: uA, productId: PRD.PR?.id, optionId: null, paxTypeId: PRD.PR?.pt.ADULT, cabinTypeId: null, seasonId: null, departureId: D("Ngood"), currency: "THB", amountMinor: 300_000, weekdayMask: null, priority: 10, updatedAt: new Date() }); // A9 ราคาต่ำกว่า
      await pool.query(`UPDATE "TripDeparture" SET reserved = 1 WHERE id = $1`, [D("Ngood")]); // แถวตรง: โควตาเอเจนซี่ (A1.4) — ว่าง 3 − 1 − 1 = 1
      await mkDep("Nfull", "2027-05-13", { cap: 2 }); await paidBk("Nf1", "Nfull"); await pool.query(`UPDATE "TripDeparture" SET reserved = 1 WHERE id = $1`, [D("Nfull")]); // แถวตรง: ว่าง 2 − 1 − 1 = 0
      await mkDep("Nstop", "2027-05-14"); await pool.query(`UPDATE "TripDeparture" SET "stopSell" = $2::jsonb WHERE id = $1`, [D("Nstop"), JSON.stringify({ reason: "qc" })]); // แถวตรง: หยุดขายทุกช่องทาง
      await mkDep("Ncanc", "2027-05-15"); V(await call("cancelDeparture", tc("oa"), { unitId: uA, departureId: D("Ncanc"), reason: "ทดสอบปลายทางยกเลิก" }, { now: NOW }), "ยกเลิก dNcanc");
      // ORACLE-EDIT L1.1 (9 ธ.ค. 2569): migration 20270210000000_liveaboard เพิ่ม CHECK TripDeparture_deckplan_needs_vessel_check (รอบที่มีผังต้องมีเรือ) —
      //   เดิมใส่ deckPlanVersionId = 'qc-deck-other' ลอย ๆ ⇒ ฟิกซ์เจอร์ MV ล้มทั้งกลุ่ม · แก้: เรือ + เวอร์ชันผังจริงขั้นต่ำใต้ร้านชั่วคราว tA (แถวตรง)
      //   เวอร์ชันเป็นร่าง (DRAFT) ⇒ ตัวกัน vessel_plan_version_guard ยอมให้ลบตอนกวาดร้าน (ลำดับ FK: รอบ → ผัง → เรือ ผ่านรอบลบหลายรอบของ cleanupTenants)
      //   สิ่งที่ข้อทดสอบคงเดิม: dNdeck มี deckPlanVersionId ต่างจากต้นทาง (null) ⇒ MOVE_TARGET_INVALID (MV ข้อปลายทาง) · ค่าคาดไม่เปลี่ยน
      const qcVessel = await insertRow("Vessel", { id: rid("vs"), tenantId: tA, unitId: uA, code: `T16-${hex(3).toUpperCase()}`.slice(0, 12), name: JSON.stringify({ th: "เรือทดสอบ T1.6", en: "QC vessel T1.6" }), status: "ACTIVE", maxGuests: 10, updatedAt: new Date() });
      const qcDeck = await insertRow("VesselDeckPlanVersion", { id: rid("dpv"), tenantId: tA, unitId: uA, vesselId: qcVessel, version: 1, status: "DRAFT", updatedAt: new Date() });
      await mkDep("Nopt", "2027-05-16", { opt: OPT2 }); await mkDep("Ndeck", "2027-05-17"); await pool.query(`UPDATE "TripDeparture" SET "vesselId" = $2, "deckPlanVersionId" = $3 WHERE id = $1`, [D("Ndeck"), qcVessel, qcDeck]); // แถวตรง: ผังต่าง
      await mkDep("Nprod", "2027-05-18", { prod: "PR2" }); await mkDep("Ncut", "2027-04-16", { hm: "12:00" });
      // W: X16 สองทิศ (A8)
      await mkDep("W", "2027-09-30"); await paidBk("Wp1", "W"); await paidBk("Wp2", "W"); await paidBk("Wp3", "W"); // Wp3: X16 ไม่จดใน snapshot (รอบ 2)
      await mkDep("Wm102", "2027-06-20"); await mkDep("Wm87", "2027-07-05"); await mkDep("Wp91", "2027-12-30"); await mkDep("Wp90", "2027-12-29");
      // R3: สินค้า T22 [REFUND_100]
      await mkDep("R3", "2027-05-11", { prod: "PR3" }); await paidBk("R3p", "R3", { prod: "PR3" }); await mkDep("R3T", "2027-05-12", { prod: "PR3" });
      // K: consent · เอเจนซี่ · PDPA (A6)
      await mkDep("K", "2027-05-20"); await paidBk("Kp", "K"); await paidBk("Kpd", "K"); await paidBk("Kerase", "K"); await paidBk("Kpii", "K"); const kag = await mkBk("Kag", "K"); MVB.Kag = kag; await agentRow(kag); await mkDep("KT", "2027-05-21");
      // F: คำขอคืนเปิด (A4) · I: กันซ้ำ (A3) · G: หลังย้าย (C10) · P: สิทธิ์ (§7)
      await mkDep("F", "2027-05-22"); await paidBk("Fp1", "F"); await paidBk("Fp2", "F"); await mkDep("FT", "2027-05-23");
      await mkDep("I", "2027-05-24"); await depBk("Ip", "I"); await depBk("Ic", "I"); await mkDep("IT", "2027-05-25"); await mkDep("IT2", "2027-05-26");
      await mkDep("G", "2027-05-27"); await paidBk("Gp", "G"); await paidBk("Gp2", "G"); await mkDep("GT", "2027-05-28"); await mkDep("GO", "2027-05-29");
      await mkDep("F4s", "2027-06-18"); await paidBk("F4a", "F4s"); await paidBk("F4b", "F4s"); await mkDep("F4t", "2027-06-19"); V(await cancelSvc("oa", D("F4s"), { confirm: 2, now: addMs(NOW, 40_000) }), "ยกเลิก dF4s (ณ NOW + 40 วินาที · F4)"); // รอบ 4
      await mkDep("P", "2027-06-05"); for (const k of ["Pe", "Pu", "Pw", "Pm", "Pf"]) await paidBk(k, "P"); await mkDep("PT", "2027-06-06");
      await mkDep("K4", "2027-06-21"); await paidBk("K4p", "K4"); await mkDep("K4T", "2027-06-22"); // ORACLE-EDIT รอบ 5 (มติ a2-6 K4 · MV-33)
      for (const [dep, n] of [["N", 2], ["W", 3], ["R3", 1], ["K", 5], ["F", 2], ["I", 2], ["G", 2], ["P", 5], ["K4", 1]] as const) V(await cancelSvc("oa", D(dep), { confirm: n }), `ยกเลิก d${dep}`);
      // ร้าน D: งานงวด/เตือน (A2) — uD X11 = 24 · uD0 X11 = 0 · AUTO_RELEASE · เตือน [7, 1]
      await insertRow("Tenant", { id: tD, name: "ทดสอบ T1.6 d", slug: `${SLUG}${STAMP}-d`, updatedAt: new Date() }); tenantIds.push(tD);
      for (const [id, tag] of [[uD, "d"], [uD0, "d0"]] as const) await insertRow("BusinessUnit", { id, tenantId: tD, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
      await mkUser("od", tD, "OWNER", ["*"], []); await mkProd("PD", tD, uD); await mkProd("PD0", tD, uD0);
      const baseD = (u: string) => [unitSet(u, "trips.tax.vatRegistered", VATREG), unitSet(u, "trips.pay.depositPct", 30), unitSet(u, "trips.pay.balanceDueDaysBefore", 20), unitSet(u, "trips.pay.overdueAction", "AUTO_RELEASE"), unitSet(u, "trips.pay.reminderDaysBefore", [7, 1])];
      await setV(tD, "od", [...baseD(uD), ...baseD(uD0), unitSet(uD, "trips.pay.overdueGraceHours", 24), unitSet(uD0, "trips.pay.overdueGraceHours", 0)]);
      for (const [k, d] of [["DC", "2027-04-20"], ["DT", "2027-04-21"], ["DF", "2027-07-10"], ["DQ", "2027-04-22"], ["DR", "2027-04-25"], ["DR2", "2027-06-10"]] as const) await mkDep(k, d, { prod: "PD" });
      await mkDep("DS", "2027-04-16", { prod: "PD", hm: "08:00" });
      for (const [k, d] of [["D0C", "2027-04-20"], ["D0T", "2027-04-21"], ["D0Q", "2027-04-22"]] as const) await mkDep(k, d, { prod: "PD0" });
      for (const k of ["m2a", "m2b", "m2c", "m2d"]) await depBk(k, "DC", { prod: "PD", a: 2 });
      await depBk("cq", "DQ", { prod: "PD" }); await depBk("rM", "DR", { prod: "PD" }); await depBk("z2", "D0C", { prod: "PD0", a: 2 }); await depBk("cz", "D0Q", { prod: "PD0" });
      const pol = await q<{ a: string | null; g: string | null }>(`SELECT "policySnapshot"->'policy'->'trips'->'values'->>'trips.pay.overdueAction' AS a, "policySnapshot"->'policy'->'trips'->'values'->>'trips.pay.overdueGraceHours' AS g FROM "TripBooking" WHERE id = ANY($1::text[]) ORDER BY id`, [[MB("m2a").id, MB("z2").id]]);
      ok(pol.every((x) => x.a === "AUTO_RELEASE") && pol.map((x) => x.g).sort().join() === "0,24", `snapshot ร้าน D ไม่ได้จด AUTO_RELEASE/X11 (ฟิกซ์เจอร์ผิด): ${fmt(pol)}`);
      await fn("runPaymentDue")(new Date("2027-03-30T00:00:00Z"), { tenantIds: [tD] }); // เตือนงวดเดิมของ rM (d = 7) ก่อนร้านยกเลิก
      const rmDue = (await dues(MB("rM").id)).map((d) => String(d.id)); ok((await outbox("trips.payment.due_soon", tD)).some((e) => rmDue.some((x) => e.idempotencyKey.includes(x))), "ฟิกซ์เจอร์: rM ไม่ได้เตือนงวดเดิม");
      const m2n = await mkBk("m2n", "DC", { prod: "PD", now: addMs(NOW, -5 * 60_000) }); MVB.m2n = m2n; // ไม่มีเงิน · งวดเดียว dueAtBooking
      ok((await dues(m2n.id)).length === 1, `ฟิกซ์เจอร์: m2n ต้องมีงวดเดียว ได้ ${(await dues(m2n.id)).length}`);
      await pool.query(`UPDATE "TripPaymentDue" SET status = 'OVERDUE' WHERE "bookingId" = $1 AND seq = 2 AND status = 'OPEN'`, [MB("m2a").id]); // แถวตรง: งวดเลยกำหนดแบบ b2 (ทาง NOTIFY_SHOP)
      V(await cancelSvc("od", D("DC"), { unit: uD, confirm: 5 }), "ยกเลิก dDC"); V(await cancelSvc("od", D("DR"), { unit: uD, confirm: 1 }), "ยกเลิก dDR"); V(await cancelSvc("od", D("D0C"), { unit: uD0, confirm: 1 }), "ยกเลิก dD0C");
      // ตัวตรวจ "สร้างแล้วหรือยัง": MOVE ที่ไม่มี consent (a2 ⇒ VALIDATION ไม่เขียน · a1 ⇒ MOVE_NOT_AVAILABLE_YET)
      A2_BUILT = !notYet(await moveSvc("oa", B("b1"), D("T"), { consent: null }));
    } catch (e) { mvFixErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์ MV ไม่สำเร็จ: ${mvFixErr}`); }
    console.log(`  ℹ️ a2 ${A2_BUILT ? "สร้างแล้ว (MOVE ไม่ตอบ MOVE_NOT_AVAILABLE_YET)" : "ยังไม่สร้าง (MOVE ⇒ MOVE_NOT_AVAILABLE_YET) — ข้อที่ต้องใช้ทางย้ายจะแดงแบบ notBuilt"}`);

    await st("MV-1", "ℹ️ scope: [โค้ด] ขอบเขต a2 (§1 [a2] · A5): ทุกไฟล์ที่ต่างจากฐานของ a2 (ก่อนรวม = merge-base(HEAD, session/trips) · หลังรวม = ช่วงคงที่ของ a2 · ORACLE-EDIT T1.6b1 ข.3) อยู่ในตาราง a2 + งบ (cancel-departure.ts +240 · core +50 · actions +10 · DepartureCancel*.tsx +120 · booking.ts +35/−0 · snapshot.ts +25/−0 · ข้อความ th/en +30) · ไม่มี migration ใหม่ · trips.prisma ไม่เปลี่ยน · ตัวควบคุมของตัวช่วยเลนผ่าน", () => scopeInfo("MV-1", () => {
      ok(t16a2ControlOk(ROOT), "ตัวควบคุมของตัวช่วยเลน T1.6a2 ไม่ผ่าน"); const mb = git(["merge-base", "HEAD", "session/trips"]).trim(); ok(mb, "ไม่มี merge-base");
      ok(t16a2ScopeControlOk(), "ตัวควบคุมของตัวตัดสินขอบเขต a2 ไม่ผ่าน (นอกตาราง/เกินงบต้องถูกจับ)"); console.log(`    ℹ️ ขอบเขต a2: ${JSON.stringify(t16a2RangeOf(ROOT))}`); // ORACLE-EDIT T1.6b1 รอบ 1 (ข.3): หลัง a2 รวม ⇒ ช่วงคงที่ของ a2 (ไม่ใช่งานของ b1)
      const p = t16a2ScopeProblems(ROOT).filter((x) => { const m = /^(?:นอกตาราง a2: |เกินงบ )(\S+)/.exec(x); return !(m && (fromA14Lane(ROOT, m[1] ?? "") || fromT19Lane(ROOT, m[1] ?? ""))); /* ORACLE-EDIT T1.9b รอบ 2 (รวมฐาน 073e74387 · union): + ไฟล์ของ T1.9 บนเลน l3 (fromT19Lane) */ }); ok(p.length === 0, p.slice(0, 6).join(" · ")); // ORACLE-EDIT A1.4a1 รอบ 3 (มติ §13 · รวม session/trips): ไฟล์ของ A1.4a1 บนเลน l4 ในงบ §5.2 (fromA14Lane · เกินงบ/นอกตาราง ⇒ ยังนับ) ไม่ใช่ของ a2 — a2 อยู่ใน session/trips แล้ว
      eq([...git(["diff", "--name-only", mb, "--", "prisma"]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", "prisma"]).split("\n")].filter((f) => f && !fromA14Lane(ROOT, f)).join(""), "", "prisma/ เปลี่ยน (a2 ไม่มี migration)"); // ORACLE-EDIT A1.4a1 รอบ 3 (มติ §13): migration/schema ของ A1.4a1 (fromA14Lane) ไม่นับ
    }));
    await st("MV-2", "[โค้ด] สัญญาโค้ด (§1 · §5.4 · A1): snapshot.ts ส่งออก rebaseSnapshotTravel และไม่ import pricing-core/pricing · booking.ts มี moveCancelledBookingInTx ที่เรียก moveCoreTx + retimeTripDuesInTx + rebaseSnapshotTravel · cancel-departure-core ส่งออก moveTargetProblemOf", async () => {
      const sn = stripComments(read(MOD + "snapshot.ts")); ok(!/from\s+["']\.\/pricing(-core)?["']/.test(sn), "snapshot.ts import pricing-core/pricing (A1 ห้าม)");
      const miss: string[] = [];
      if (typeof SNAPM.mod?.rebaseSnapshotTravel !== "function") miss.push("snapshot.rebaseSnapshotTravel");
      const bkSrc = stripComments(read(MOD + "booking.ts")); const mvf = fnBody(bkSrc, "moveCancelledBookingInTx"); if (!mvf) miss.push("booking.moveCancelledBookingInTx");
      const core = await tryImport("@/lib/modules/trips/cancel-departure-core"); if (typeof core.mod?.moveTargetProblemOf !== "function") miss.push("cancel-departure-core.moveTargetProblemOf");
      if (miss.length) nb(`ยังไม่มี ${miss.join(" · ")}`);
      const bad = ["moveCoreTx", "retimeTripDuesInTx", "rebaseSnapshotTravel"].filter((n) => !new RegExp(`\\b${n}\\(`).test(mvf)); ok(bad.length === 0, `moveCancelledBookingInTx ไม่เรียก ${bad.join(" ")}`);
    });
    let b1Snap0: Rec = {};
    await st("MV-3", "[บริการ] b1 (PAID 820,000) → dT (ราคาเฉพาะรอบ 4,000 · ราคาสูงกว่า) consent PHONE + evidenceRef ⇒ ok · choice MOVE · ยอด/VAT/เก็บแทน/รายการ/ladder/quote/policy/at คงเดิม (A1 A9) · snapshot.travel = วัน/เวลา dT · refs.slotId = dT · TripBooking.departureId/travelDate + TripBookingItem.departureId = dT (A7) · version ขยับ (A3) · ไม่มี TripMoneyEvent · ที่นั่ง dC −2 dT +2 · แถวผล MOVED · trips.booking.changed", async () => {
      needMV(); const b = B("b1"); const pre = await preOf(b, D("C"), D("T")); b1Snap0 = pre.snap;
      const v = mvOk(await moveSvc("oa", b, D("T"), { consent: consentOf(MVNOW, { evidenceRef: "QC-EVID-b1" }) }), "ย้าย b1");
      ok(v.choice === "MOVE" && deepHas(v, D("T")) && deepHas(v, num((await bk(b.id)).version)), `ผลของบริการ (choice MOVE · รอบใหม่ · version ใหม่): ${fmt(v)}`);
      const bad = await movedProblems(b, D("C"), D("T"), pre); ok(bad.length === 0, bad.join(" · "));
      eq(num(asRec(asRec((await bk(b.id)).policySnapshot)?.totals)?.payableSatang), 2 * ONE, "ยอดคงเดิม (ราคาปลายทางสูงกว่า ไม่เก็บเพิ่ม · A9)");
    });
    await st("MV-4", "[บริการ] หลังย้าย (A1 · A7 · C10): ตารางยกเลิกนับจากวันใหม่ — recomputeFromSnapshot CANCEL CUSTOMER ณ 2027-04-20 12:00 ของ b1 ⇒ daysBefore 1 (ตัวควบคุม: snapshot ก่อนย้าย ⇒ 0) · cancelChoice ของลิ้นชัก = null · ทางลูกค้า quoteBookSelfCancel เปิดตามปกติ · กุญแจเตือน 1 วัน (tripsMsgKey reminder1Day จากแถวการจอง) = กุญแจของรอบ/วันใหม่ ≠ ของรอบเดิม", async () => {
      needMV(); const b = B("b1"); needMoved((await bk(b.id)).departureId === D("T"), "b1 ยังไม่ถูกย้าย (MV-3)");
      const rc = SNAPM.mod?.recomputeFromSnapshot; ok(typeof rc === "function", "ไม่มี recomputeFromSnapshot");
      const at = "2027-04-20T05:00:00.000Z"; const d = (snap: unknown) => asRec(asRec((rc as AnyFn)(snap, { kind: "CANCEL", at, reasonKind: "CUSTOMER" }))?.value)?.daysBefore;
      eq([d(b1Snap0), d((await bk(b.id)).policySnapshot)], [0, 1], "daysBefore ก่อน/หลังย้าย");
      eq(await vmChoice(b, NOW), null, "cancelChoice หลังย้าย");
      const sq = await selfQuote(b, addMs(NOW, HOUR)); ok(sq.ok === true, `quoteBookSelfCancel หลังย้าย: ${fmt(sq)}`);
      const NC = await tryImport("@/lib/modules/trips/notify-core"); const mk = NC.mod?.tripsMsgKey; ok(typeof mk === "function", "ไม่มี tripsMsgKey");
      // ORACLE-EDIT T1.6a2 รอบ 2 (ข้ออ้างผู้สร้างจริง: keyId รับเฉพาะ [a-z0-9_-] และแปลงเลขเป็น A–J ⇒ กุญแจไม่มี id/วันดิบ): เทียบกุญแจจากแถวการจองจริงกับกุญแจที่คาดของรอบใหม่ (ฟังก์ชันจริง) · ตัวควบคุม: กุญแจของรอบเดิมต่างกัน
      const row = await bk(b.id); const kOf = (dep: unknown, ymd: unknown) => (mk as AnyFn)("reminder1Day", { bookingId: b.id, departureId: dep, travelDate: ymd }) as string | null;
      const got = kOf(row.departureId, await travelDateOf(b.id)), want = kOf(D("T"), "2027-04-21"), old = kOf(D("C"), "2027-04-20");
      ok(typeof got === "string" && got === want && typeof old === "string" && old !== got, `กุญแจเตือน 1 วัน: แถว ${got} · คาด ${want} · รอบเดิม ${old}`);
    });
    await st("MV-5", "[บริการ] b9 (โค้ดส่วนลด 10% · 375,000) → dT ⇒ TripPromoRedemption ยัง ACTIVE (ไม่ปล่อย · ไม่ dropPromo · N6) · ยอด 375,000 · snapshot.promo เดิม · cancelChoice ก่อนย้าย ≠ null (ตัวควบคุม) หลังย้าย = null (A7)", async () => {
      needMV(); const b = B("b9"); ok((await vmChoice(b, NOW)) !== null, "ตัวควบคุม: cancelChoice ก่อนย้ายต้องไม่ใช่ null"); const pre = await preOf(b, D("C"), D("T"));
      mvOk(await moveSvc("oa", b, D("T")), "ย้าย b9"); const bad = await movedProblems(b, D("C"), D("T"), pre);
      if ((await q<Rec>(`SELECT status FROM "TripPromoRedemption" WHERE "bookingId" = $1`, [b.id])).map((x) => x.status).join() !== "ACTIVE") bad.push("โปรโมชันไม่ ACTIVE");
      if (num(asRec(asRec((await bk(b.id)).policySnapshot)?.totals)?.payableSatang) !== PROMO_B9) bad.push("ยอดไม่ใช่ 375,000"); if ((await vmChoice(b, NOW)) !== null) bad.push("cancelChoice หลังย้ายไม่ใช่ null");
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-6", "[บริการ] ความยินยอม/ร่องรอยของ b1 (A6 · A8 · C13): แถวผลเก็บ consent เต็ม {channel PHONE · at · note · evidenceRef} by STAFF at = NOW · audit trips.booking.cancel_choice มี MOVE · PHONE · รอบเดิม/ใหม่ · version · hash ≥ 3 ค่า (คีย์ · เนื้อหา · snapshot เดิม) และไม่มี note/evidenceRef · outbox cancel_choice_made choice MOVE (คีย์ …:MOVE:…) targetDepartureId = dT ไม่มี note · trips.booking.changed ไม่มี note", async () => {
      needMV(); const b = B("b1"); const oc = (await q<Rec>(`SELECT * FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND "bookingId" = $2`, [D("C"), b.id]))[0] ?? {}; needMoved(oc.choice === "MOVED", "b1 ยังไม่ถูกย้าย (MV-3)");
      const bad: string[] = []; const cs = asRec(oc.consent) ?? {};
      if (cs.channel !== "PHONE" || cs.note !== MV_NOTE || cs.evidenceRef !== "QC-EVID-b1" || isoOf(cs.at) !== addMs(MVNOW, -10 * 60_000).toISOString() || oc.by !== "STAFF" || isoOf(oc.at) !== MVNOW.toISOString()) bad.push(`แถวผล ${fmt([cs, oc.by, isoOf(oc.at)])}`);
      const au = (await audits("trips.booking.cancel_choice")).filter((a) => a.targetId === b.id); const last = au[au.length - 1] ?? {}; const aj = JSON.stringify([last.before, last.after]);
      for (const s of ["MOVE", "PHONE", D("C"), D("T")]) if (!aj.includes(s)) bad.push(`audit ไม่มี ${s}`); if (hex64(aj) < 3) bad.push(`audit hash < 3 (${hex64(aj)} · ต้องมี sha256 snapshot เดิม)`); if (!/^[0-9a-f]{64}$/.test(String(asRec(last.after)?.snapshotSha256Before ?? ""))) bad.push("C6 audit after.snapshotSha256Before"); // ORACLE-EDIT รอบ 2 (มติ C6)
      const mo = (await choiceMade(b)).filter((e) => asRec(e.payload)?.choice === "MOVE"); if (mo.length !== 1 || !mo[0]?.idempotencyKey.includes(":MOVE:") || asRec(mo[0]?.payload)?.targetDepartureId !== D("T")) bad.push(`cancel_choice_made ${fmt(mo)}`);
      const ch = (await outbox("trips.booking.changed")).filter((e) => asRec(e.payload)?.bookingId === b.id);
      const all = JSON.stringify([last, mo, ch]); if (all.includes(MV_NOTE) || all.includes("QC-EVID-b1") || all.includes("ลูกค้ายินยอม")) bad.push("note/evidenceRef รั่วใน audit/outbox");
      for (const s of piiOf([b])) if (all.includes(s)) bad.push(`ข้อมูลบุคคล ${s}`);
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-7", "[บริการ] งวดใหม่ (A1 · A2 · B1) ร้าน D (X11 24): m2a (แบบ b2 · งวด 2 OVERDUE) → dDT ⇒ OPEN · dueAt = NOW + max(X11, 24 ชม.) (±1 นาที) · m2b → dDF (10 ก.ค.) ⇒ dueAt = สูตรเดิม 20 วันก่อน = 2027-06-20T16:59:00Z · m2d → dDS (เริ่ม 16 เม.ย. 08:xx) ⇒ dueAt ≤ เวลาเริ่ม · m2n (ไม่มีเงิน · งวดเดียว dueAtBooking) → dDT ⇒ dueAt = NOW + 24 ชม. OPEN · ทุกใบ: ยอด/จำนวนงวดเดิม · snapshot ตรงตารางงวด · ค่าที่ใช้จริงอยู่ในแถวผล (consent) + audit", async () => {
      needMV(); const bad: string[] = []; const nowPlus = MVNOW.getTime() + 24 * HOUR;
      const one = async (k: string, tgt: string, check: (due: Rec, tg: { s: Date }) => string | null) => {
        const b = MB(k); const pre = await preOf(b, D("DC"), D(tgt)); mvOk(await moveSvc("od", b, D(tgt)), `ย้าย ${k}`);
        for (const x of await movedProblems(b, D("DC"), D(tgt), pre)) bad.push(`${k}: ${x}`);
        const open = (await dues(b.id)).filter((d) => d.status !== "PAID"); const last = open[open.length - 1]; if (!last) { bad.push(`${k}: ไม่มีงวดค้าง`); return; }
        const tg = await depInfo(D(tgt)); const why = check(last, { s: new Date(tg?.s ?? 0) }); if (why) bad.push(`${k}: ${why}`);
        const iso = isoOf(last.dueAt).slice(0, 16); const oc = (await q<Rec>(`SELECT consent FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND "bookingId" = $2`, [D("DC"), b.id]))[0];
        const au = (await audits("trips.booking.cancel_choice", tD)).filter((a) => a.targetId === b.id).pop();
        if (!JSON.stringify(oc?.consent ?? {}).includes(iso)) bad.push(`${k}: แถวผล (consent) ไม่จดวันครบ ${iso}`); if (!JSON.stringify([au?.before, au?.after]).includes(iso)) bad.push(`${k}: audit ไม่จดวันครบ ${iso}`);
        if (isoOf(asRec(au?.after)?.balanceDueAt) !== isoOf(last.dueAt)) bad.push(`${k}: C6 audit after.balanceDueAt ${String(asRec(au?.after)?.balanceDueAt)} ≠ ${isoOf(last.dueAt)}`); // ORACLE-EDIT รอบ 2 (มติ C6)
      };
      const near = (d: Rec) => { const t = new Date(d.dueAt as string).getTime(); return t >= nowPlus && t <= nowPlus + 60_000 ? null : `dueAt ${isoOf(d.dueAt)} ≠ NOW+24 ชม.`; };
      await one("m2a", "DT", (d) => near(d) ?? (d.status === "OPEN" ? null : `สถานะ ${d.status} (OVERDUE ต้องกลับ OPEN)`));
      await one("m2b", "DF", (d) => (isoOf(d.dueAt) === "2027-06-20T16:59:00.000Z" ? null : `dueAt ${isoOf(d.dueAt)} ≠ สูตรเดิม 2027-06-20T16:59:00Z`));
      await one("m2d", "DS", (d, tg) => { const t = new Date(d.dueAt as string).getTime(); return t <= tg.s.getTime() && t > NOW.getTime() ? null : `dueAt ${isoOf(d.dueAt)} ต้อง ≤ เวลาเริ่ม ${tg.s.toISOString()}`; });
      await one("m2n", "DT", (d) => near(d) ?? (d.status === "OPEN" ? null : `สถานะ ${d.status}`));
      ok(bad.length === 0, bad.slice(0, 8).join(" · "));
    });
    await st("MV-8", "[บริการ] balanceDueAt ที่ร้านกรอก (A2 · A3): m2c → dDT ด้วย NOW + 1 ชม. (เร็วกว่า NOW + 24 ชม.) ⇒ VALIDATION ไม่เขียน · หลังเวลาเริ่มรอบปลายทาง ⇒ VALIDATION ไม่เขียน · NOW + 3 วัน ⇒ ok และงวดค้าง dueAt = ค่าที่กรอกตรงตัว · ค่าอยู่ในแถวผล/audit", async () => {
      needMV(); const b = MB("m2c"); const st0 = await stateOf(b, [D("DC"), D("DT")]); const tg = await depInfo(D("DT"));
      const rE = await moveSvc("od", b, D("DT"), { balanceDueAt: addMs(MVNOW, HOUR).toISOString() }); mvNo(rE, "balanceDueAt เร็วไป", ["VALIDATION"]);
      const rL = await moveSvc("od", b, D("DT"), { balanceDueAt: addMs(new Date(tg?.s ?? 0), HOUR).toISOString() }); mvNo(rL, "balanceDueAt หลังเริ่ม", ["VALIDATION"]);
      eq(await stateOf(b, [D("DC"), D("DT")]), st0, "ไม่เขียน");
      // ORACLE-EDIT รอบ 5 (มติ a2-6 K2): BALANCE_DUE_AT_INVALID คืน fields ที่มี balanceDueAt · ตัวแปลงของจอ (resolveFailureOf) ⇒ เหตุ BALANCE_DUE_AT_INVALID ช่อง balanceDueAt · ช่อง balanceDueAt ของฟอร์มผูก aria-invalid + ข้อความใต้ช่อง
      const k2: string[] = []; const rfo = (await tryImport("@/lib/modules/trips/cancel-departure-core")).mod?.resolveFailureOf as AnyFn | undefined; if (typeof rfo !== "function") k2.push("ไม่มี resolveFailureOf");
      for (const [n, r] of [["เร็วไป", rE], ["หลังเริ่ม", rL]] as const) {
        if (!(tags(r).includes("BALANCE_DUE_AT_INVALID") && ((asRec(r.details)?.fields as unknown[] | undefined) ?? []).includes("balanceDueAt"))) k2.push(`K2 ${n}: ${fmt(r).slice(0, 120)}`);
        if (typeof rfo === "function") { const m = asRec(rfo(r)) ?? {}; if (m.reason !== "BALANCE_DUE_AT_INVALID" || m.field !== "balanceDueAt") k2.push(`K2 ${n} จอ: ${fmt(m)}`); }
      }
      const mvSrc = stripComments(read(`${COMP}/DepartureCancelMove.tsx`)); const dueLbl = /<label\b[^>]*>(?:(?!<\/label>)[\s\S])*name="balanceDueAt"(?:(?!<\/label>)[\s\S])*<\/label>/.exec(mvSrc)?.[0] ?? "";
      if (!/aria-invalid=\{err\?\.field === "balanceDueAt"/.test(dueLbl) || !/fieldErr\("balanceDueAt"\)/.test(dueLbl)) k2.push(`K2 ช่อง balanceDueAt ไม่ผูก aria-invalid/ข้อความใต้ช่อง (${dueLbl.slice(0, 80)})`);
      ok(k2.length === 0, k2.join(" · "));
      const want = addMs(MVNOW, 3 * DAY).toISOString(); const pre = await preOf(b, D("DC"), D("DT")); mvOk(await moveSvc("od", b, D("DT"), { balanceDueAt: want }), "ย้าย m2c");
      const bad = await movedProblems(b, D("DC"), D("DT"), pre); const open = (await dues(b.id)).filter((d) => d.status !== "PAID");
      if (!open.length || open.some((d) => isoOf(d.dueAt) !== want)) bad.push(`dueAt ${fmt(open.map((d) => isoOf(d.dueAt)))} ≠ ${want}`);
      const oc = (await q<Rec>(`SELECT consent FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND "bookingId" = $2`, [D("DC"), b.id]))[0]; if (!JSON.stringify(oc?.consent ?? {}).includes(want.slice(0, 16))) bad.push("แถวผลไม่จด balanceDueAt");
      ok(bad.length === 0, bad.join(" · "));
    });
    const moved = ["m2a", "m2b", "m2c", "m2d", "m2n", "z2"];
    await st("MV-9", "[งาน] B1 · A2: runPaymentDue (ร้าน D) ณ NOW + 1 นาที · NOW + 24 ชม. + 1 นาที · NOW + 2 วัน ⇒ การจองที่ย้ายแล้ว (m2a m2b m2c m2d m2n · z2 ของหน่วย X11 = 0) ไม่มีคำขอคืนเงิน (ไม่ AUTO_RELEASE ไม่ว่า snapshot จดอะไร) · สถานะการจองเดิม · แถวผล MOVED · ณ NOW + X11 + 1 นาที งวดยังไม่ OVERDUE · ตัวควบคุม: cq (X11 24) และ cz (X11 0) บนรอบปกติ ⇒ OVERDUE + คำขอ AUTO_RELEASE (SYSTEM · CUSTOMER)", async () => {
      needMV(); const z = MB("z2"); const pre = await preOf(z, D("D0C"), D("D0T")); mvOk(await moveSvc("od", z, D("D0T"), { unit: uD0 }), "ย้าย z2 (X11 = 0)");
      const zb = await movedProblems(z, D("D0C"), D("D0T"), pre); ok(zb.length === 0, `z2: ${zb.join(" · ")}`);
      for (const k of moved) needMoved((await outOf(MB(k))).choice === "MOVED", `${k} ยังไม่ถูกย้าย (MV-7/MV-8)`);
      const st0 = Object.fromEntries(await Promise.all(moved.map(async (k) => [k, String((await bk(MB(k).id)).status)] as const))); const bad: string[] = [];
      const run = async (t: Date, notOverdue: string[]) => {
        await fn("runPaymentDue")(t, { tenantIds: [tD] });
        for (const k of moved) { const b = MB(k); const rq = await reqs(b.id); if (rq.length) bad.push(`${t.toISOString()} ${k}: มีคำขอคืน ${fmt(rq.map((r) => [r.by, r.reasonKind, r.status]))}`); if ((await bk(b.id)).status !== st0[k]) bad.push(`${k} สถานะ ${(await bk(b.id)).status}`); if ((await outOf(b)).choice !== "MOVED") bad.push(`${k} แถวผล ${(await outOf(b)).choice}`); }
        for (const k of notOverdue) if ((await dues(MB(k).id)).some((d) => d.status === "OVERDUE")) bad.push(`${t.toISOString()} ${k}: งวด OVERDUE ทันทีหลังย้าย`);
      };
      await run(addMs(MVNOW, 60_000), ["z2", "m2a", "m2n"]); await run(addMs(MVNOW, 24 * HOUR + 60_000), ["m2a", "m2n"]); await run(addMs(MVNOW, 2 * DAY), []);
      for (const k of ["cq", "cz"]) { const b = MB(k); const rq = await reqs(b.id); if (!(await dues(b.id)).some((d) => d.status === "OVERDUE") || !rq.some((r) => r.by === "SYSTEM" && r.reasonKind === "CUSTOMER")) bad.push(`ตัวควบคุม ${k}: งวด ${fmt((await dues(b.id)).map((d) => d.status))} คำขอ ${fmt(rq.map((r) => [r.by, r.reasonKind]))}`); }
      ok(bad.length === 0, bad.slice(0, 8).join(" · "));
    });
    await st("MV-10", "[งาน] A2 เตือนงวดวันใหม่: rM ได้เตือนงวดเดิม (d = 7 · 30 มี.ค.) → ร้านยกเลิก dDR → ย้ายไป dDR2 (10 มิ.ย.) ⇒ งวดครบ 2027-05-21T16:59Z · runPaymentDue ณ 2027-05-15 ⇒ trips.payment.due_soon ของ rM เพิ่ม (เตือนเก่าไม่กันเตือนวันใหม่) · การจองที่ย้ายแล้วยังไม่มีคำขอคืน (คิวลองซ้ำ)", async () => {
      needMV(); const b = MB("rM"); const ids0 = (await dues(b.id)).map((d) => String(d.id));
      const soon = async () => { const ids = [...ids0, ...(await dues(b.id)).map((d) => String(d.id))]; return (await outbox("trips.payment.due_soon", tD)).filter((e) => asRec(e.payload)?.bookingId === b.id || ids.some((x) => e.idempotencyKey.includes(x))).length; };
      const s0 = await soon(); ok(s0 >= 1, "ตัวควบคุม: ไม่มีเตือนงวดเดิม"); const pre = await preOf(b, D("DR"), D("DR2"));
      mvOk(await moveSvc("od", b, D("DR2")), "ย้าย rM"); const bad = await movedProblems(b, D("DR"), D("DR2"), pre);
      const open = (await dues(b.id)).filter((d) => d.status !== "PAID"); if (open.some((d) => isoOf(d.dueAt) !== "2027-05-21T16:59:00.000Z")) bad.push(`dueAt ${fmt(open.map((d) => isoOf(d.dueAt)))}`);
      await fn("runPaymentDue")(new Date("2027-05-15T00:00:00Z"), { tenantIds: [tD] });
      if (!((await soon()) > s0)) bad.push(`เตือนวันใหม่ไม่ยิง (${s0} → ${await soon()})`);
      // ORACLE-EDIT รอบ 2 (จุดเบี่ยงกุญแจ <dueId>:<d>:<dueAt> ของผู้สร้าง): ตัวควบคุม — การจองที่ไม่ได้ย้าย (cq) ยังใช้กุญแจรูปเดิม trips.payment.due_soon:<dueId>:<d> (t0.7 JB-2)
      { const cqIds = (await dues(MB("cq").id)).map((d) => String(d.id)); const ks = (await outbox("trips.payment.due_soon", tD)).map((e) => e.idempotencyKey).filter((k) => cqIds.some((x) => k.includes(x)));
        if (!ks.length || !ks.every((k) => cqIds.some((x) => new RegExp(`^trips\\.payment\\.due_soon:${x}:\\d+$`).test(k)))) bad.push(`ตัวควบคุม cq กุญแจเตือน ${fmt(ks)}`); }
      for (const k of [...moved, "rM"]) if ((await reqs(MB(k).id)).length) bad.push(`${k}: มีคำขอคืน (คิวลองซ้ำ)`);
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-11", "[บริการ] ปลายทางทุกสภาพไม่เขียนอะไร (A8 · §4.2): Np1 → ตัวเลือกอื่น · ผังดาดฟ้าต่าง · สินค้าอื่น · รอบยกเลิก (ทางเดิม) · รอบที่ร้านยกเลิก (dC และต้นทางเอง) · เริ่มแล้ว (dS) · หยุดขาย · เต็มรวม reserved · เลยปิดรับ COUNTER · หน่วยอื่น · ไม่มีปลายทาง ⇒ ปฏิเสธ (MOVE_TARGET_INVALID / SOLD_OUT / NOT_FOUND / VALIDATION) ไม่เขียน · ตัวควบคุม: Np2 → dNcut ก่อนปิดรับ ok · Np1 → dNgood (ว่าง 1 หลังหัก reserved · ราคาต่ำกว่า ⇒ ยอดเดิม A9) ok", async () => {
      needMV(); const b = MB("Np1"); const all = ["N", "Ngood", "Nfull", "Nstop", "Ncanc", "Nopt", "Ndeck", "Nprod", "Ncut", "C", "S", "X"].map(D); const st0 = await stateOf(b, all); const TI = ["MOVE_TARGET_INVALID"];
      const cases: [string, string | null, string[], Date?][] = [["Nopt", D("Nopt"), TI], ["Ndeck", D("Ndeck"), TI], ["Nprod", D("Nprod"), TI], ["Ncanc", D("Ncanc"), TI], ["dC", D("C"), TI], ["ต้นทาง", D("N"), TI], ["dS", D("S"), TI], ["Nstop", D("Nstop"), TI],
        ["Nfull", D("Nfull"), ["MOVE_TARGET_INVALID", "SOLD_OUT"]], ["Ncut", D("Ncut"), TI, addMs(NOW, 7 * HOUR)], ["หน่วยอื่น", D("X"), ["MOVE_TARGET_INVALID", "NOT_FOUND"]], ["ไม่มีปลายทาง", null, ["VALIDATION"]]];
      const bad: string[] = [];
      for (const [n, t, codes, at] of cases) { const r = await moveSvc("oa", b, t, { now: at }); if (notYet(r)) nb(`${n}: MOVE_NOT_AVAILABLE_YET`); if (!(r.ok === false && codes.some((c) => tags(r).includes(c)))) bad.push(`${n}: ${fmt(r).slice(0, 100)}`); if ((await stateOf(b, all)) !== st0) { bad.push(`${n}: เขียนแล้ว`); break; } }
      ok(bad.length === 0, bad.join(" · "));
      const b2 = MB("Np2"); const p2 = await preOf(b2, D("N"), D("Ncut")); mvOk(await moveSvc("oa", b2, D("Ncut")), "ตัวควบคุม Np2 → dNcut ก่อนปิดรับ"); const x2 = await movedProblems(b2, D("N"), D("Ncut"), p2);
      const r0 = num((await depRow(D("Ngood"))).reserved); const p1 = await preOf(b, D("N"), D("Ngood")); mvOk(await moveSvc("oa", b, D("Ngood")), "ตัวควบคุม Np1 → dNgood"); const x1 = await movedProblems(b, D("N"), D("Ngood"), p1);
      if (num((await depRow(D("Ngood"))).reserved) !== r0) x1.push("reserved ของ dNgood เปลี่ยน"); if (num(asRec(asRec((await bk(b.id)).policySnapshot)?.totals)?.payableSatang) !== ONE) x1.push("ยอดไม่ใช่ 410,000 (ราคาปลายทางต่ำกว่า ⇒ คงยอดเดิม · A9)");
      ok(x2.length === 0 && x1.length === 0, [...x2.map((x) => `Np2 ${x}`), ...x1.map((x) => `Np1 ${x}`)].join(" · "));
    });
    await st("MV-12", "[บริการ] X16 สองทิศ (A8 · |Δวัน| ≤ X16 จาก snapshot = 90 · นับจากวันเดินทางของรอบที่ยกเลิก 30 ก.ย.): Wp1 → −102 วัน / +91 วัน ⇒ MOVE_TARGET_INVALID ไม่เขียน · Wp1 → +90 (ขอบ) ok · Wp2 → −87 ok · Wp3 (แถวตรง: snapshot ไม่มี X16) ⇒ ปฏิเสธ ไม่เขียน · D7 ลิ้นชัก Wp3 th/en = trips-bk-resolve-move-unavailable ไม่มีฟอร์มย้าย", async () => {
      needMV(); const b = MB("Wp1"); const x16 = asRec(asRec(asRec(asRec((await bk(b.id)).policySnapshot)?.policy)?.trips)?.values)?.["trips.cancel.moveFreeWithinDays"]; eq(x16, 90, "ฟิกซ์เจอร์: X16 ใน snapshot");
      const all = ["W", "Wm102", "Wp91", "Wp90", "Wm87"].map(D); const st0 = await stateOf(b, all);
      mvNo(await moveSvc("oa", b, D("Wm102")), "−102 วัน", ["MOVE_TARGET_INVALID"]); mvNo(await moveSvc("oa", b, D("Wp91")), "+91 วัน", ["MOVE_TARGET_INVALID"]); eq(await stateOf(b, all), st0, "ไม่เขียน");
      // ORACLE-EDIT T1.6a2 รอบ 2 (ข้ออ้างผู้สร้างจริง: เดิมตรวจที่นั่งต้นทางของ Wp1 หลังย้าย Wp2 ออกจากรอบเดียวกันแล้ว) ⇒ ตรวจผลของแต่ละใบทันทีหลังย้ายใบนั้น
      const p1 = await preOf(b, D("W"), D("Wp90")); mvOk(await moveSvc("oa", b, D("Wp90")), "+90 วัน"); const bad = await movedProblems(b, D("W"), D("Wp90"), p1);
      const b2 = MB("Wp2"); const p2 = await preOf(b2, D("W"), D("Wm87")); mvOk(await moveSvc("oa", b2, D("Wm87")), "−87 วัน"); bad.push(...(await movedProblems(b2, D("W"), D("Wm87"), p2)));
      // ORACLE-EDIT รอบ 2 (จุดเบี่ยง 7 ของผู้สร้าง · A8 "X16 อ่านจาก snapshot" · ห้ามตกไปอ่านค่าตั้งสด): snapshot ไม่มี X16 (แถวตรง) ⇒ ปฏิเสธ ไม่เขียน · ตัวควบคุม = Wp1/Wp2 ข้างบน
      const b3 = MB("Wp3"); await pool.query(`UPDATE "TripBooking" SET "policySnapshot" = "policySnapshot" #- '{policy,trips,values,trips.cancel.moveFreeWithinDays}' WHERE id = $1`, [b3.id]);
      const all3 = ["W", "Wm87"].map(D); const s3 = await stateOf(b3, all3); mvNo(await moveSvc("oa", b3, D("Wm87")), "X16 ไม่จดใน snapshot"); if ((await stateOf(b3, all3)) !== s3) bad.push("Wp3 (ไม่มี X16) เขียนแล้ว");
      for (const L of ["th", "en"] as const) { const h3 = await drawerAt("oa", b3, NOW, L), h1 = await drawerAt("oa", MB("Kag"), NOW, L); // ORACLE-EDIT รอบ 3 (มติ D7) · ตัวควบคุม: การจองที่ยังรอและมี X16 (Kag ถ้ายังไม่ย้าย) ไม่แสดงป้ายนี้
        if (!has(h3, "trips-bk-resolve-move-unavailable") || has(h3, "trips-bk-resolve-move")) bad.push(`D7 ${L}: ลิ้นชัก Wp3 ต้องมี trips-bk-resolve-move-unavailable และไม่มีฟอร์มย้าย`);
        const tx3 = unent(byTestid(h3, "trips-bk-resolve-move-unavailable")); if (L === "en" && THAI.test(tx3)) bad.push("D7 en มีอักษรไทย"); for (const c of RAW_CODES) if (tx3.includes(c)) bad.push(`D7 รหัสดิบ ${c}`);
        if (has(h1, "trips-bk-resolve-move-unavailable")) bad.push(`D7 ${L}: ตัวควบคุม Kag มีป้ายไม่มี X16`); }
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-13", "[บริการ] ทางเลือกต้องอยู่ใน cancelOptions (§5.2 · A8): สินค้า PR3 (T22 [REFUND_100]) ⇒ รอบที่ยกเลิกมี cancelOptions [REFUND_100] · MOVE ⇒ ปฏิเสธ ไม่เขียน (ตัวควบคุม: สินค้าค่าเริ่ม ย้ายได้ = MV-3)", async () => {
      needMV(); eq((await depRow(D("R3"))).cancelOptions, ["REFUND_100"], "ฟิกซ์เจอร์ cancelOptions"); const b = MB("R3p"); const all = [D("R3"), D("R3T")]; const st0 = await stateOf(b, all);
      mvNo(await moveSvc("oa", b, D("R3T")), "MOVE นอก cancelOptions", ["VALIDATION"]); // รอบ 2: code VALIDATION (reason ไม่ตรึง · ผู้สร้างใช้ MOVE_NOT_OFFERED) eq(await stateOf(b, all), st0, "ไม่เขียน");
    });
    await st("MV-14", "[บริการ] consent (A6 · §4.2): Kp → dKT — ไม่มี consent · note 2 ตัว · note 301 ตัว · note มีเบอร์โทร/อีเมล (CONSENT_NOTE_PII) · at อนาคต · ไม่มี at · ช่องทางนอกชุด · AGENT บนการจองที่ไม่ใช่เอเจนซี่ ⇒ VALIDATION ไม่เขียน · D3: at ก่อนเวลาร้านยกเลิก / อนาคต ⇒ CONSENT_AT_INVALID · D2: evidenceRef อักขระนอกชุด/ยาว 121 ⇒ VALIDATION · เบอร์ ⇒ CONSENT_NOTE_PII · ตัวควบคุม: at = เวลายกเลิกพอดี + evidenceRef ถูกรูป ⇒ ok", async () => {
      needMV(); const b = MB("Kp"); const all = [D("K"), D("KT")]; const st0 = await stateOf(b, all); const bad: string[] = [];
      const cases: [string, Rec | null, string[]][] = [["ไม่มี consent", null, ["VALIDATION"]], ["note สั้น", consentOf(MVNOW, { note: "ab" }), ["VALIDATION"]], ["note ยาว", consentOf(MVNOW, { note: "ก".repeat(301) }), ["VALIDATION"]],
        ["note เบอร์", consentOf(MVNOW, { note: "ลูกค้ายินยอม โทร 081-234-5678" }), ["CONSENT_NOTE_PII"]], ["note อีเมล", consentOf(MVNOW, { note: "ยืนยันทาง somchai.qc@example.com แล้ว" }), ["CONSENT_NOTE_PII"]],
        ["at อนาคต", consentOf(MVNOW, { at: addMs(MVNOW, HOUR).toISOString() }), ["CONSENT_AT_INVALID"]], ["at ก่อนร้านยกเลิก (D3)", consentOf(MVNOW, { at: addMs(NOW, -60_000).toISOString() }), ["CONSENT_AT_INVALID"]], ["ไม่มี at", { channel: "PHONE", note: MV_NOTE }, ["VALIDATION"]], ["ช่องทาง FAX", consentOf(MVNOW, { channel: "FAX" }), ["VALIDATION"]],
        ["AGENT ไม่ใช่เอเจนซี่", consentOf(MVNOW, { channel: "AGENT" }), ["VALIDATION"]],
        // ORACLE-EDIT รอบ 3 (มติ D2): evidenceRef อักขระนอก [A-Za-z0-9 ._/-] · ยาว > 120 ⇒ VALIDATION · มีเบอร์โทร ⇒ CONSENT_NOTE_PII · อีเมล ('@' นอกชุดอักขระ) ⇒ VALIDATION หรือ CONSENT_NOTE_PII
        ["evidenceRef อักขระนอกชุด", consentOf(MVNOW, { evidenceRef: "SLIP#2027" }), ["VALIDATION"]], ["evidenceRef ยาว 121", consentOf(MVNOW, { evidenceRef: "R".repeat(121) }), ["VALIDATION"]],
        ["evidenceRef เบอร์โทร", consentOf(MVNOW, { evidenceRef: "LINE 0812345678" }), ["CONSENT_NOTE_PII"]], ["evidenceRef อีเมล", consentOf(MVNOW, { evidenceRef: "somchai.qc@example.com" }), ["VALIDATION", "CONSENT_NOTE_PII"]]];
      for (const [n, c, codes] of cases) { const r = await moveSvc("oa", b, D("KT"), { consent: c }); if (notYet(r)) nb(`${n}: MOVE_NOT_AVAILABLE_YET`); if (!(r.ok === false && codes.some((x) => tags(r).includes(x)))) bad.push(`${n}: ${fmt(r).slice(0, 100)}`); if ((await stateOf(b, all)) !== st0) { bad.push(`${n}: เขียนแล้ว`); break; } }
      ok(bad.length === 0, bad.join(" · ")); const pre = await preOf(b, D("K"), D("KT")); mvOk(await moveSvc("oa", b, D("KT"), { consent: consentOf(MVNOW, { channel: "LINE", at: NOW.toISOString(), evidenceRef: "LINE-CHAT/2027.04_ok 15" }) }), "ตัวควบคุม consent ถูกต้อง (at = เวลาร้านยกเลิกพอดี · evidenceRef ถูกรูป)");
      const x = await movedProblems(b, D("K"), D("KT"), pre); ok(x.length === 0, x.join(" · "));
    });
    await st("MV-15", "[บริการ] เอเจนซี่ (A6 · §5.2 · N11): Kag (เอเจนซี่ไม่มีเงิน · แถวตรง ⇒ แถวผล AGENCY_MONEY_HELD) ไม่มีเหตุผล ⇒ ปฏิเสธ ไม่เขียน · มีเหตุผล + ช่องทาง AGENT ⇒ FORBIDDEN AGENCY_NOT_ENABLED ไม่เขียน [ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม) — เดิม VALIDATION / ย้ายได้] · b12 (เอเจนซี่มีเงิน · AGENCY_MONEY_HELD บน dA) → dT ⇒ FORBIDDEN AGENCY_NOT_ENABLED ไม่เขียน", async () => {
      needMV(); const b = MB("Kag"); const all = [D("K"), D("KT")]; const st0 = await stateOf(b, all);
      eq((await outOf(b)).choice, "AGENCY_MONEY_HELD", "แถวผล Kag"); mvNo(await moveSvc("oa", b, D("KT"), { consent: consentOf(MVNOW, { channel: "AGENT" }) }), "เอเจนซี่ไม่มีเหตุผล", ["FORBIDDEN", "VALIDATION"]); eq(await stateOf(b, all), st0, "ไม่เขียน"); /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): เดิม ["VALIDATION"] */
      const b12 = B("b12"); const s12 = await stateOf(b12, [D("A"), D("T")]); mvNo(await moveSvc("oa", b12, D("T"), { reason: "เอเจนซี่ขอย้าย" }), "เอเจนซี่มีเงิน", ["AGENCY_NOT_ENABLED"]);
      ok(tags(await moveSvc("oa", b12, D("T"), { reason: "เอเจนซี่ขอย้าย" })).includes("FORBIDDEN"), "ต้อง code FORBIDDEN"); eq(await stateOf(b12, [D("A"), D("T")]), s12, "b12 ไม่เขียน");
      /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): เดิม mvOk + movedProblems + consent.channel AGENT */ mvNo(await moveSvc("oa", b, D("KT"), { consent: consentOf(MVNOW, { channel: "AGENT" }), reason: "เอเจนซี่แจ้งลูกค้ายินยอม" }), "เอเจนซี่มีเหตุผล", ["AGENCY_NOT_ENABLED"]);
      eq([await stateOf(b, all), (await outOf(b)).choice], [st0, "AGENCY_MONEY_HELD"], "Kag ไม่เขียน");
    });
    await st("MV-16", "[บริการ] PDPA (A6): Kpd ย้ายพร้อม evidenceRef ⇒ แถวผลมี note + evidenceRef · ลบผู้จอง (onBookerPartyErased · partyId ของผู้จอง) ⇒ แถวผลไม่มี note/evidenceRef (คง channel · at) · ตัวควบคุม: Kp (ไม่ถูกลบ) ยังมี note · D4: Kerase ลบผู้จองก่อนแล้วย้าย ⇒ ok แถวผลไม่มี note/evidenceRef มี channel + at", async () => {
      needMV(); const b = MB("Kpd"); mvOk(await moveSvc("oa", b, D("KT"), { consent: consentOf(MVNOW, { evidenceRef: "QC-EVID-Kpd", at: MVNOW.toISOString() }) }), "ย้าย Kpd (D3 ขอบ at = now)");
      const oc = async (x: Bk) => asRec((await q<Rec>(`SELECT consent FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND "bookingId" = $2`, [D("K"), x.id]))[0]?.consent) ?? {};
      const c0 = await oc(b); eq([c0.note, c0.evidenceRef], [MV_NOTE, "QC-EVID-Kpd"], "ก่อนลบ");
      const er = PDPAM.mod?.onBookerPartyErased; ok(typeof er === "function", "ไม่มี onBookerPartyErased"); const party = (await bk(b.id)).bookerPartyId; ok(party, "ฟิกซ์เจอร์: ไม่มี bookerPartyId");
      await (er as AnyFn)({ tenantId: tA, payload: { partyId: party } }); const c1 = await oc(b); const bad: string[] = [];
      if (c1.note || c1.evidenceRef || JSON.stringify(c1).includes(MV_NOTE) || JSON.stringify(c1).includes("QC-EVID-Kpd")) bad.push(`หลังลบยังมี ${fmt(c1)}`); if (c1.channel !== "PHONE" || !c1.at) bad.push(`channel/at หาย ${fmt(c1)}`);
      if ((await oc(MB("Kp"))).note !== MV_NOTE) needMoved(false, "ตัวควบคุม Kp ไม่มี note (MV-14)");
      // ORACLE-EDIT รอบ 3 (มติ D4): ลบผู้จองก่อนแล้วย้าย ⇒ ย้ายได้ แถวผลไม่เก็บ note/evidenceRef (เก็บ channel + at)
      const ke = MB("Kerase"); await (er as AnyFn)({ tenantId: tA, payload: { partyId: (await bk(ke.id)).bookerPartyId } }); const pe = await preOf(ke, D("K"), D("KT"));
      mvOk(await moveSvc("oa", ke, D("KT"), { consent: consentOf(MVNOW, { evidenceRef: "QC-EVID-erased" }) }), "D4 ย้ายการจองที่ลบผู้จองแล้ว"); bad.push(...(await movedProblems(ke, D("K"), D("KT"), pe)).map((x) => `D4 ${x}`));
      const ce = await oc(ke); if (ce.note || ce.evidenceRef || JSON.stringify(ce).includes(MV_NOTE) || ce.channel !== "PHONE" || !ce.at) bad.push(`D4 แถวผล ${fmt(ce)}`);
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-17", "[บริการ] คำขอคืนเปิด (A4): Fp1 แถวผล PENDING + คำขอติดป้ายเปิด (แถวตรง: คำขอที่ถอนแล้วกลับ QUOTED — แทนทางเปิดคำขอแบบ LATE) ⇒ REFUND_IN_PROGRESS ไม่เขียน · ตัวควบคุม: คำขอกลับ WITHDRAWN ⇒ ย้ายได้ · Fp2 แถวผล REFUND (คำขอ APPROVED) ⇒ CHOICE_ALREADY_MADE|REFUND_IN_PROGRESS ไม่เขียน · ถอน ⇒ ย้ายได้ · หลังย้ายไม่มีคำขอติดป้าย DEPARTURE_CANCEL เปิด", async () => {
      needMV(); const all = [D("F"), D("FT")]; const bad: string[] = [];
      const f1 = MB("Fp1"); V(await resolveSvc("oa", f1, "REFUND"), "REFUND Fp1"); const r1 = await flaggedOf(f1); V(await call("withdrawTripRefund", staff(), { requestId: r1.id, reason: "ลูกค้าขอย้ายวันแทน", idempotencyKey: `w${hex(6)}` }, { canDecide: true }), "ถอน Fp1");
      eq((await outOf(f1)).choice, "PENDING", "ฟิกซ์เจอร์: แถวผล Fp1 กลับ PENDING");
      await pool.query(`UPDATE "TripRefundRequest" SET status = 'QUOTED' WHERE id = $1`, [r1.id]); // แถวตรง
      const s1 = await stateOf(f1, all); mvNo(await moveSvc("oa", f1, D("FT")), "Fp1 คำขอเปิด", ["REFUND_IN_PROGRESS"]); if ((await stateOf(f1, all)) !== s1) bad.push("Fp1 เขียนแล้ว");
      await pool.query(`UPDATE "TripRefundRequest" SET status = 'WITHDRAWN' WHERE id = $1`, [r1.id]); const p1 = await preOf(f1, D("F"), D("FT")); mvOk(await moveSvc("oa", f1, D("FT")), "ตัวควบคุม Fp1"); bad.push(...(await movedProblems(f1, D("F"), D("FT"), p1)).map((x) => `Fp1 ${x}`));
      const f2 = MB("Fp2"); V(await resolveSvc("oa", f2, "REFUND"), "REFUND Fp2"); const s2 = await stateOf(f2, all);
      mvNo(await moveSvc("oa", f2, D("FT")), "Fp2 แถวผล REFUND", ["CHOICE_ALREADY_MADE", "REFUND_IN_PROGRESS"]); if ((await stateOf(f2, all)) !== s2) bad.push("Fp2 เขียนแล้ว");
      { const r = await moveSvc("oa", f2, D("FT"), { version: num((await bk(f2.id)).version) - 1 }); if (!(r.ok === false && tags(r)[0] === "STATE_CONFLICT" && !tags(r).includes("CHOICE_ALREADY_MADE"))) bad.push(`C3 รุ่นผิดต้องมาก่อน CHOICE_ALREADY_MADE: ${fmt(r).slice(0, 100)}`); if ((await stateOf(f2, all)) !== s2) bad.push("C3 เขียน"); } // ORACLE-EDIT รอบ 2 (มติ C3)
      V(await call("withdrawTripRefund", staff(), { requestId: (await flaggedOf(f2)).id, reason: "ลูกค้าขอย้ายวันแทน", idempotencyKey: `w${hex(6)}` }, { canDecide: true }), "ถอน Fp2");
      const p2 = await preOf(f2, D("F"), D("FT")); mvOk(await moveSvc("oa", f2, D("FT")), "Fp2 หลังถอน"); bad.push(...(await movedProblems(f2, D("F"), D("FT"), p2)).map((x) => `Fp2 ${x}`));
      if ((await openMarked(f1)).length + (await openMarked(f2)).length) bad.push("ยังมีคำขอติดป้ายเปิดหลังย้าย");
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-18", "[บริการ] กันซ้ำ/รุ่น (A3 · A7): Ip รุ่นเก่า ⇒ STATE_CONFLICT ไม่เขียน · คีย์ K ⇒ ok (version ขยับ) · K ซ้ำเนื้อหาเดิม ⇒ replayed ไม่เขียน · รับเงินสดหลังย้าย (payTx · ไม่ต้องมีเลขอ้างอิง) ⇒ ok (ตัวควบคุม: Ic ที่ยังรอ ⇒ DEPARTURE_CANCELLED_SLIP_ONLY) · K ซ้ำหลังการจองถูกแก้ ⇒ ยัง replayed · K + note ต่าง / ปลายทางต่าง / balanceDueAt ⇒ IDEMPOTENCY_CONFLICT", async () => {
      needMV(); const b = MB("Ip"); const all = [D("I"), D("IT"), D("IT2")]; const v0 = num((await bk(b.id)).version); const s0 = await stateOf(b, all);
      mvNo(await moveSvc("oa", b, D("IT"), { version: v0 - 1 }), "รุ่นเก่า", ["STATE_CONFLICT"]); eq(await stateOf(b, all), s0, "ไม่เขียน");
      const K = `mvK${hex(6)}`; const c = consentOf(MVNOW); const pre = await preOf(b, D("I"), D("IT")); mvOk(await moveSvc("oa", b, D("IT"), { key: K, consent: c, version: v0 }), "ย้าย Ip");
      const bad = await movedProblems(b, D("I"), D("IT"), pre); const s1 = await stateOf(b, all);
      const r1 = await moveSvc("oa", b, D("IT"), { key: K, consent: c, version: v0 }); if (!(r1.ok === true && replayedOf(r1))) bad.push(`ซ้ำ 1: ${fmt(r1)}`); if ((await stateOf(b, all)) !== s1) bad.push("ซ้ำ 1 เขียน");
      codeR(await pay(MB("Ic"), 10_000, { now: NOW, tender: "CASH", reference: null }), "STATE_CONFLICT", "ตัวควบคุม Ic เงินสด", "DEPARTURE_CANCELLED_SLIP_ONLY");
      const pc = await pay(b, 10_000, { now: addMs(NOW, HOUR), tender: "CASH", reference: null }); if (pc.ok !== true) bad.push(`เงินสดหลังย้าย: ${fmt(pc)}`);
      const s2 = await stateOf(b, all); const r2 = await moveSvc("oa", b, D("IT"), { key: K, consent: c, version: v0, now: addMs(NOW, 2 * HOUR) }); if (!(r2.ok === true && replayedOf(r2))) bad.push(`ซ้ำหลังแก้: ${fmt(r2)}`); if ((await stateOf(b, all)) !== s2) bad.push("ซ้ำ 2 เขียน");
      const conf: [string, string, Rec, string | undefined][] = [["note ต่าง", D("IT"), { ...c, note: `${MV_NOTE} (แก้)` }, undefined], ["ปลายทางต่าง", D("IT2"), c, undefined], ["balanceDueAt", D("IT"), c, addMs(NOW, 3 * DAY).toISOString()]];
      for (const [n, t, cc, due] of conf) { const r = await moveSvc("oa", b, t, { key: K, version: v0, consent: cc, balanceDueAt: due }); if (!tags(r).includes("IDEMPOTENCY_CONFLICT")) bad.push(`${n}: ${fmt(r).slice(0, 80)}`); }
      if ((await stateOf(b, all)) !== s2) bad.push("IDEMPOTENCY_CONFLICT เขียน");
      { const r = await moveSvc("oa", b, D("IT2"), { now: addMs(NOW, 3 * HOUR) }); if (!(r.ok === false && tags(r)[0] === "STATE_CONFLICT" && tags(r).includes("NOT_CANCELLED_BY_SHOP"))) bad.push(`C3 คีย์ใหม่หลังย้าย: ${fmt(r).slice(0, 100)}`); if ((await stateOf(b, all)) !== s2) bad.push("C3 คีย์ใหม่หลังย้าย เขียน"); } // ORACLE-EDIT รอบ 2 (มติ C3)
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-19", "[บริการ] หลังย้าย (C10): Gp ย้ายไป dGT แล้ว changeTripBooking → dGO (รอบปกติ ราคาเท่ากัน) ⇒ ok ตามทางปกติ (ไม่ถูกรั้วรอบที่ร้านยกเลิก) · แถวผล (dG, Gp) ยัง MOVED · Gp2 ย้ายไป dGT แล้วร้านยกเลิก dGT ⇒ แถวผลใหม่ (dGT, Gp2) PENDING · แถวผลเดิม (dG, Gp2) ยัง MOVED", async () => {
      needMV(); const g = MB("Gp"), g2 = MB("Gp2"); mvOk(await moveSvc("oa", g, D("GT")), "ย้าย Gp"); mvOk(await moveSvc("oa", g2, D("GT")), "ย้าย Gp2");
      const ctx = staff(); const ln = lineOf(D("GO"), "PR", 1); const qt = V(await call("quoteTrips", ctx, { lines: [ln] }, {}), "quote");
      V(await call("changeTripBooking", ctx, { bookingId: g.id, expectedVersion: num((await bk(g.id)).version), line: ln, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: `mc${hex(6)}` }, {}), "เปลี่ยนปกติหลังย้าย");
      const bad: string[] = []; if ((await bk(g.id)).departureId !== D("GO")) bad.push("Gp ไม่อยู่ dGO");
      const ocs = async (x: Bk) => (await q<Rec>(`SELECT "departureId", choice FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [x.id])).map((r) => `${r.departureId === D("G") ? "G" : r.departureId === D("GT") ? "GT" : "?"}:${r.choice}`);
      if ((await ocs(g)).join() !== "G:MOVED") bad.push(`Gp แถวผล ${await ocs(g)}`);
      V(await cancelSvc("oa", D("GT"), { confirm: 1, now: addMs(MVNOW, HOUR) }), "ยกเลิก dGT"); if ((await ocs(g2)).sort().join() !== "G:MOVED,GT:PENDING") bad.push(`Gp2 แถวผล ${await ocs(g2)}`); // รอบ 3: ยกเลิกหลังการย้าย
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-20", "[บริการ] แข่ง 5 คู่ ×2 (ไม่มี deadlock/THROW · ค่าคงที่ที่นั่ง/เงิน · แถวผลสอดคล้อง): MOVE ∥ MOVE (ปลายทางต่าง) ⇒ สำเร็จ 1 · MOVE ∥ REFUND ⇒ สำเร็จ 1 · MOVE ∥ NO_MONEY ⇒ สำเร็จ 1 · MOVE ∥ ยกเลิกรอบปลายทาง (ทางเดิม · รอบว่าง) ⇒ สำเร็จ 1 · MOVE ∥ รับเงิน (payTx) ⇒ ไม่พัง อย่างน้อย 1 สำเร็จ", async () => {
      needMV(); const bad: string[] = []; const throwish = (r: Rec) => r.ok === "THROW" || /40P01|deadlock/i.test(fmt(r)); let n = 0;
      for (const kind of ["mm", "mr", "mn", "mc", "mp", "mm", "mr", "mn", "mc", "mp"]) {
        n++; const tag = `MX${n}`; const day = String(n).padStart(2, "0"); await mkDep(tag, `2027-07-${day}`); const P0 = await mkBk(`${tag}p`, tag); await payOk(P0, ONE); const U0 = await mkBk(`${tag}u`, tag); const Pd = await mkBk(`${tag}d`, tag); await payOk(Pd, num((await dues(Pd.id))[0]?.amountSatang));
        V(await cancelSvc("oa", D(tag), { confirm: 3 }), `ยกเลิก ${tag}`); await mkDep(`${tag}T1`, `2027-07-${String(n + 12).padStart(2, "0")}`); await mkDep(`${tag}T2`, `2027-07-${String(n + 13).padStart(2, "0")}`);
        const T1 = D(`${tag}T1`), T2 = D(`${tag}T2`), src = D(tag); const who = kind === "mn" ? U0 : kind === "mp" ? Pd : P0; const v = num((await bk(who.id)).version);
        const a = moveSvc("oa", who, T1, { version: v });
        const other: Promise<Rec> = kind === "mm" ? moveSvc("oa", who, T2, { version: v }) : kind === "mr" ? resolveSvc("oa", who, "REFUND", { version: v }) : kind === "mn" ? resolveSvc("oa", who, "NO_MONEY", { version: v })
          : kind === "mc" ? call("cancelDeparture", tc("oa"), { unitId: uA, departureId: T1, reason: "แข่งยกเลิกปลายทาง" }, { now: NOW }) : pay(who, 10_000, { now: NOW });
        const [ra, rb] = await Promise.all([a, other]);
        if (notYet(ra)) nb(`${kind}#${n}: MOVE_NOT_AVAILABLE_YET`);
        if (throwish(ra) || throwish(rb)) { bad.push(`${kind}#${n} THROW ${fmt(ra).slice(0, 60)} ${fmt(rb).slice(0, 60)}`); continue; }
        const wins = [ra, rb].filter((x) => x.ok === true).length; if (kind !== "mp" && wins !== 1) bad.push(`${kind}#${n} สำเร็จ ${wins}`); if (kind === "mp" && wins < 1) bad.push(`mp#${n} ไม่สำเร็จเลย`);
        const row = await bk(who.id); const oc = (await q<Rec>(`SELECT choice FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND "bookingId" = $2`, [src, who.id]))[0]?.choice;
        if ((row.departureId !== src) !== (oc === "MOVED")) bad.push(`${kind}#${n} การจองอยู่ ${row.departureId === src ? "ต้นทาง" : "ปลายทาง"} แต่แถวผล ${oc}`);
        if (ra.ok === true && row.departureId !== T1) bad.push(`${kind}#${n} MOVE สำเร็จแต่ไม่อยู่ T1`);
        if (kind === "mr" && rb.ok === true && (await openMarked(who)).length !== 1) bad.push(`mr#${n} REFUND ชนะแต่ไม่มีคำขอติดป้าย`); if (kind === "mr" && ra.ok === true && (await openMarked(who)).length) bad.push(`mr#${n} ย้ายแล้วยังมีคำขอ`);
        if (kind === "mc" && (await depRow(T1)).status === "CANCELLED" && row.departureId === T1) bad.push(`mc#${n} การจองอยู่บนรอบที่ยกเลิก`);
        if (kind === "mp" && rb.ok === true && num(row.paidSatang) !== num((await dues(Pd.id))[0]?.amountSatang) + 10_000) bad.push(`mp#${n} ยอดจ่าย ${row.paidSatang}`);
        for (const d of [src, T1, T2]) { try { await seatInv(d, `${kind}#${n}`); } catch (e) { bad.push(errMsg(e)); } }
        for (const x of [P0, U0, Pd]) { const mi = await moneyInv(x.id); if (mi.length) bad.push(`${kind}#${n} ${x.key} ${mi.join(",")}`); }
      }
      ok(bad.length === 0, bad.slice(0, 8).join(" · "));
    });
    await st("MV-21", "[บริการ] สิทธิ์ §7 (booking.edit) ที่บริการ + ระดับสำเร็จรูป: none · mvview (\"ทัวร์: ดู\") · st · req · cxl ⇒ FORBIDDEN ไม่เขียน · MANAGER หน่วยอื่น / ร้าน B ⇒ NOT_FOUND · edt (มีแต่ booking.edit) · mvuse (\"ทัวร์: ใช้งาน\" · permissionsForLevel มี booking.edit) · wild (trips.*) · MANAGER ⇒ ok", async () => {
      needMV(); const pfl = LEVELS.mod?.permissionsForLevel; ok(typeof pfl === "function", "ไม่มี permissionsForLevel"); eq(asRec((pfl as AnyFn)("trips", "USE", {}))?.["trips.booking.edit"], true, "ระดับ USE มี trips.booking.edit (§7 ✓)");
      const f = MB("Pf"); const all = [D("P"), D("PT")]; const s0 = await stateOf(f, all); const bad: string[] = [];
      for (const t of ["none", "mvview", "st", "req", "cxl"]) { const r = await moveSvc(t, f, D("PT")); if (!(r.ok === false && r.code === "FORBIDDEN")) bad.push(`${t}: ${fmt(r).slice(0, 60)}`); }
      for (const t of ["mgx", "ob"]) { const r = await moveSvc(t, f, D("PT"), { unit: uA }); if (!(r.ok === false && r.code === "NOT_FOUND")) bad.push(`${t}: ${fmt(r).slice(0, 60)}`); }
      if ((await stateOf(f, all)) !== s0) bad.push("ผู้ไม่มีสิทธิ์เขียนแล้ว"); ok(bad.length === 0, bad.join(" · "));
      for (const [t, k] of [["edt", "Pe"], ["mvuse", "Pu"], ["wild", "Pw"], ["mg", "Pm"]] as const) { const r = await moveSvc(t, MB(k), D("PT")); if (notYet(r)) nb(`${t}: MOVE_NOT_AVAILABLE_YET`); if (r.ok !== true) bad.push(`${t}: ${fmt(r).slice(0, 80)}`); }
      ok(bad.length === 0, bad.join(" · "));
    });
    let RM: Record<string, Bk> | null = null;
    await st("MV-22", "[action] resolveCancelledBookingAction(slug, FormData) MOVE ด้วยช่อง §9 (targetDepartureId consentChannel consentNote) โดยผู้ไม่มี booking.edit (req · none · mvview) ⇒ { ok:false, code:\"FORBIDDEN\" } ไม่ throw ไม่เขียน (รอบเล็กบนนาฬิกาจริง)", async () => {
      needMV(); RM = await mkRealMini("MVR", [{ k: "a", pay: "full" }, { k: "b", pay: "full" }]); const real = Date.now();
      await mkDep("MVRT", ymdBkk(new Date(real + 42 * DAY)), { hm: "10:10" }); await mkDep("MVRX", ymdBkk(new Date(real + 140 * DAY)), { hm: "10:20" }); await mkDep("MVRO", ymdBkk(new Date(real + 43 * DAY)), { hm: "10:30", opt: OPT2 });
      await mkDep("MVRC", ymdBkk(new Date(real + 44 * DAY)), { hm: "10:40" }); V(await call("cancelDeparture", tc("oa"), { unitId: uA, departureId: D("MVRC"), reason: "ทดสอบปลายทางยกเลิก" }, { now: new Date(real) }), "ยกเลิก MVRC");
      const b = RM.b as Bk; const all = [D("MVR"), D("MVRT")]; const s0 = await stateOf(b, all); const bad: string[] = [];
      for (const t of ["req", "none", "mvview"]) { const r = await runAction(MVACT.mod?.resolveCancelledBookingAction, t, `/app/u/${SLUG_A}/trips/bookings`, [SLUG_A, mvForm({ bookingId: b.id, expectedVersion: num((await bk(b.id)).version), choice: "MOVE", targetDepartureId: D("MVRT"), consentChannel: "PHONE", consentNote: MV_NOTE, idempotencyKey: `am${hex(6)}` })]);
        if (!(r.ok === false && r.code === "FORBIDDEN")) bad.push(`${t}: ${fmt(r).slice(0, 80)}`); }
      if ((await stateOf(b, all)) !== s0) bad.push("เขียนแล้ว"); ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-23", "[หน้า+action] ลิ้นชัก (§9 · A6 · A8): edt เห็น trips-bk-resolve-move (ช่อง targetDepartureId consentChannel consentNote · ตัวเลือกรอบมี dMVRT ไม่มีรอบเกิน X16/ตัวเลือกอื่น/ยกเลิก/ต้นทาง · ข้อความ \"ตารางคืนเงินนับจากวันเดินทางใหม่\" + \"ห้ามใส่ชื่อ\" · อังกฤษไม่มีอักษรไทย · ไม่มีรหัสดิบ/อัตโนมัติ) · req ไม่เห็น · R3p (ไม่มี MOVE_DATE) ไม่เห็น · ส่งฟอร์มที่เรนเดอร์จริงผ่าน action (edt) ⇒ ย้ายจริง · หลังย้ายลิ้นชักไม่มีปุ่มย้าย", async () => {
      needMV(); ok(RM?.a, "MV-22 ไม่ผ่าน (ไม่มีรอบเล็ก)"); const b = RM?.a as Bk; const real = new Date(); const bad: string[] = [];
      const h = await drawerAt("edt", b, real); if (!has(h, "trips-bk-resolve-move")) { if (!A2_BUILT) nb("ลิ้นชักยังไม่มี trips-bk-resolve-move"); throw new AssertFail("ลิ้นชักไม่มี trips-bk-resolve-move"); }
      const frag = byTestid(h, "trips-bk-resolve-move"); const fl = fieldsOf(frag);
      for (const n of ["targetDepartureId", "consentChannel", "consentNote", "consentAt", "consentEvidenceRef", "balanceDueAt"]) if (!(n in fl) && !choicesOf(frag, n).length) bad.push(`ฟอร์มขาดช่อง ${n}`); // รอบ 2: +ชื่อช่องมติ C5
      if (fl.consentAt) bad.push(`C5 consentAt ต้องว่างเป็นค่าเริ่ม (ได้ ${fl.consentAt})`);
      const opts = choicesOf(frag, "targetDepartureId"); if (!opts.includes(D("MVRT"))) bad.push(`ตัวเลือกรอบไม่มี dMVRT (${opts.length})`); for (const x of ["MVRX", "MVRO", "MVRC", "MVR"]) if (opts.includes(D(x))) bad.push(`ตัวเลือกรอบมี d${x}`);
      const tx = unent(frag); if (!tx.includes("ตารางคืนเงินนับจากวันเดินทางใหม่")) bad.push("ไม่มีบรรทัด ตารางคืนเงินนับจากวันเดินทางใหม่ (A6/Q7)"); if (!tx.includes("ห้ามใส่ชื่อ")) bad.push("ไม่มีคำเตือน ห้ามใส่ชื่อ/เบอร์");
      for (const c of RAW_CODES) if (tx.includes(c)) bad.push(`รหัสดิบ ${c}`); if (/อัตโนมัติ/.test(tx)) bad.push("อัตโนมัติ");
      const en = unent(byTestid(await drawerAt("edt", b, real, "en"), "trips-bk-resolve-move")); if (!en || THAI.test(en) || /automatic/i.test(en)) bad.push("en: ไม่มี/มีอักษรไทย/automatic");
      if (has(await drawerAt("req", b, real), "trips-bk-resolve-move")) bad.push("req เห็นปุ่มย้าย"); if (has(await drawerAt("oa", MB("R3p"), NOW), "trips-bk-resolve-move")) bad.push("R3p (ไม่มี MOVE_DATE) เห็นปุ่มย้าย");
      const at = new Date(Date.now() - 60_000); const bkkLocal = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(at).replace(" ", "T");
      const send: Record<string, string> = { ...fl, targetDepartureId: D("MVRT"), consentChannel: "PHONE", consentNote: MV_NOTE };
      for (const n of Object.keys(fl)) if (/consent/i.test(n) && /at$/i.test(n) && !fl[n]) { const ty = new RegExp(`<input\\b[^>]*name="${n}"[^>]*>`).exec(frag)?.[0] ?? ""; send[n] = /type="datetime-local"/.test(ty) ? bkkLocal : at.toISOString(); }
      send.choice ??= "MOVE"; send.bookingId ??= b.id; send.expectedVersion ??= String((await bk(b.id)).version); send.idempotencyKey ??= `af${hex(6)}`;
      const pre = await preOf(b, D("MVR"), D("MVRT")); const r = await runAction(MVACT.mod?.resolveCancelledBookingAction, "edt", `/app/u/${SLUG_A}/trips/bookings`, [SLUG_A, mvForm(send)]);
      if (notYet(r)) nb("action: MOVE_NOT_AVAILABLE_YET"); if (r.ok !== true) bad.push(`ส่งฟอร์ม: ${fmt(r).slice(0, 120)} (ช่อง ${Object.keys(send).join(",")})`);
      else { bad.push(...(await movedProblems(b, D("MVR"), D("MVRT"), pre))); if (has(await drawerAt("edt", b, new Date()), "trips-bk-resolve-move")) bad.push("หลังย้ายยังมีปุ่มย้าย"); }
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-24", "[หน้า] การ์ดสถานะของรอบ (§9 · H6): dC (ย้าย b1 b9) ⇒ trips-depcancel-status มี \"ย้ายแล้ว 2\" · ตัวควบคุม: dC2 (ไม่มีการย้าย) ไม่มี \"ย้ายแล้ว\"", async () => {
      needMV(); needMoved((await movedOfC()).size === 2, "dC ยังไม่มีการย้าย 2 ใบ (MV-3/MV-5)");
      const s = unent(byTestid(await pageAt("departures", { dep: D("C") }), "trips-depcancel-status")); ok(/ย้ายแล้ว\s*2\b/.test(s), `การ์ด dC: ${s.slice(0, 160)}`);
      if (DEP.C2) { const s2 = unent(byTestid(await pageAt("departures", { dep: D("C2") }), "trips-depcancel-status")); ok(s2 && !/ย้ายแล้ว/.test(s2), `การ์ด dC2: ${s2.slice(0, 120)}`); }
    });
    // ═══ ORACLE-EDIT T1.6a2 รอบ 3 (มติ a2-3 D1 D5 · ข้อสอบเพิ่มที่มติสั่ง) ═══
    await st("MV-26", "[งาน] D1 (RT-1): คิวลองยื่น AUTO_RELEASE ซ้ำ — งวด OVERDUE ของการจองที่ย้ายแล้ว (m2b · AUTO_RELEASE ใน snapshot · แถวตรง 55 แถว วันครบก่อน) ไม่บังงวดของการจองปกติ cr (OVERDUE ไม่มีคำขอ · แถวตรง) ⇒ cr ได้คำขอ AUTO_RELEASE · more.retry = false · แถวของ m2b ไม่มีคำขอ · ตัวควบคุม: แถวปลอมเข้าเงื่อนไขคิวเดิมครบ (สถานะ/วันครบ/นโยบาย) และเรียงก่อน cr", async () => {
      needMV(); const m = MB("m2b"); needMoved((await outOf(m)).choice === "MOVED", "m2b ยังไม่ถูกย้าย (MV-7)");
      await mkDep("DQ2", "2027-04-23", { prod: "PD" }); const cr = await mkBk("cr", "DQ2", { prod: "PD" }); MVB.cr = cr; await payOk(cr, num((await dues(cr.id))[0]?.amountSatang));
      await pool.query(`UPDATE "TripPaymentDue" SET status = 'OVERDUE' WHERE "bookingId" = $1 AND seq = 2`, [cr.id]); // แถวตรง: เปลี่ยนเป็น OVERDUE รอบก่อนแต่ยื่นคำขอไม่สำเร็จ
      const crDue = (await dues(cr.id)).find((d) => num(d.seq) === 2); ok(crDue?.status === "OVERDUE" && (await reqs(cr.id)).length === 0, "ฟิกซ์เจอร์ cr");
      const fake: string[] = []; try {
        for (let i = 0; i < 55; i++) fake.push(await insertRow("TripPaymentDue", { id: rid("fd"), tenantId: tD, unitId: uD, bookingId: m.id, seq: 100 + i, kind: "BALANCE", amountSatang: 1, vatableSatang: 1, passThroughSatang: 0, paidSatang: 0, paidPassThroughSatang: 0, dueAt: addMs(new Date(crDue?.dueAt as string), -(i + 1) * HOUR), status: "OVERDUE", updatedAt: new Date() })); // แถวตรง
        const act = (await q<{ a: string | null }>(`SELECT "policySnapshot"->'policy'->'trips'->'values'->>'trips.pay.overdueAction' AS a FROM "TripBooking" WHERE id = $1`, [m.id]))[0]?.a; eq(act, "AUTO_RELEASE", "ตัวควบคุม: m2b จด AUTO_RELEASE");
        eq((await q(`SELECT 1 FROM "TripPaymentDue" WHERE id = ANY($1::text[]) AND status = 'OVERDUE' AND "dueAt" < $2`, [fake, crDue?.dueAt])).length, 55, "ตัวควบคุม: แถวปลอม 55 แถวเรียงก่อน cr");
        const j = asRec(await fn("runPaymentDue")(addMs(MVNOW, 4 * DAY), { tenantIds: [tD] })) ?? {}; const bad: string[] = [];
        if (!(await reqs(cr.id)).some((r) => r.by === "SYSTEM" && r.reasonKind === "CUSTOMER")) bad.push(`cr ไม่ได้คำขอ AUTO_RELEASE (งาน ${fmt(j)})`); if (asRec(j.more)?.retry === true) bad.push(`more.retry ค้าง ${fmt(j.more)}`);
        if ((await reqs(m.id)).length) bad.push("m2b มีคำขอคืน"); ok(bad.length === 0, bad.join(" · "));
      } finally { if (fake.length) await pool.query(`DELETE FROM "TripPaymentDue" WHERE id = ANY($1::text[])`, [fake]); }
    });
    await st("MV-27", "[บริการ+งาน] ย้ายแล้วรอบปลายทางถูกร้านยกเลิกอีก (C10 · A2): m2a อยู่บน dDT → ร้านยกเลิก dDT ⇒ แถวผลใหม่ (dDT, m2a) PENDING (แถวผลเดิม (dDC) ยัง MOVED) · ย้ายครั้งที่สองไป dDF ⇒ ok · runPaymentDue หลังเลยกำหนด ⇒ ไม่มีคำขอคืน (ไม่ AUTO_RELEASE) · ตัวควบคุม: cq (ไม่ได้ย้าย) มีคำขอ AUTO_RELEASE", async () => {
      needMV(); const b = MB("m2a"); needMoved((await bk(b.id)).departureId === D("DT"), "m2a ไม่อยู่ dDT (MV-7)");
      const n = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1 AND status IN ('CONFIRMED','PART_PAID','PAID')`, [D("DT")]))[0]?.n ?? 0;
      const tCancel = addMs(MVNOW, 2 * HOUR); V(await cancelSvc("od", D("DT"), { unit: uD, confirm: n, now: tCancel }), "ยกเลิก dDT");
      const ocs = async () => (await q<Rec>(`SELECT "departureId", choice FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [b.id])).map((r) => `${r.departureId === D("DC") ? "DC" : r.departureId === D("DT") ? "DT" : "?"}:${r.choice}`).sort().join();
      const bad: string[] = []; if ((await ocs()) !== "DC:MOVED,DT:PENDING") bad.push(`แถวผลหลังยกเลิกซ้ำ ${await ocs()}`);
      const t2 = addMs(tCancel, HOUR); const pre = await preOf(b, D("DT"), D("DF"));
      mvOk(await moveSvc("od", b, D("DF"), { now: t2, consent: consentOf(t2) }), "ย้ายครั้งที่สอง"); bad.push(...(await movedProblems(b, D("DT"), D("DF"), pre)));
      if ((await ocs()) !== "DC:MOVED,DT:MOVED") bad.push(`แถวผลหลังย้ายครั้งที่สอง ${await ocs()}`);
      await fn("runPaymentDue")(new Date("2027-06-25T00:00:00Z"), { tenantIds: [tD] }); if ((await reqs(b.id)).length) bad.push("m2a มีคำขอคืน (AUTO_RELEASE)");
      if (!(await reqs(MB("cq").id)).some((r) => r.by === "SYSTEM")) bad.push("ตัวควบคุม cq ไม่มีคำขอ AUTO_RELEASE");
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-28", "[บริการ] MOVE กับ payTx สองลำดับ (ต่อจาก MV-20 ที่แข่งพร้อมกัน): (ก) Pa รับเงินโอน (มีเลขอ้างอิง) บนรอบที่ร้านยกเลิกก่อน แล้วย้ายด้วย version ใหม่ ⇒ ok · ย้ายด้วย version เก่า (ก่อนรับเงิน) ⇒ STATE_CONFLICT ไม่เขียน · (ข) Pb ย้ายก่อน แล้วรับเงินสด (ไม่มีเลขอ้างอิง · รอบปกติ) ⇒ ok · ยอดจ่าย/ค่าคงที่เงิน/ที่นั่งถูก · ไม่มีคำขอคืน", async () => {
      needMV(); await mkDep("PX", "2027-06-12"); const pa = await mkBk("PXa", "PX"); await payOk(pa, num((await dues(pa.id))[0]?.amountSatang)); const pb = await mkBk("PXb", "PX"); await payOk(pb, num((await dues(pb.id))[0]?.amountSatang));
      V(await cancelSvc("oa", D("PX"), { confirm: 2 }), "ยกเลิก dPX"); await mkDep("PXT", "2027-06-13"); const bad: string[] = [];
      const va = num((await bk(pa.id)).version); const paid0 = num((await bk(pa.id)).paidSatang);
      V(await pay(pa, 10_000, { now: addMs(MVNOW, 60_000) }), "รับเงินโอนบนรอบที่ร้านยกเลิก"); const all = [D("PX"), D("PXT")]; const s0 = await stateOf(pa, all);
      const rs = await moveSvc("oa", pa, D("PXT"), { version: va, now: addMs(MVNOW, 2 * 60_000) }); if (notYet(rs)) nb("MOVE_NOT_AVAILABLE_YET"); if (!(rs.ok === false && tags(rs)[0] === "STATE_CONFLICT")) bad.push(`version ก่อนรับเงิน: ${fmt(rs).slice(0, 80)}`); if ((await stateOf(pa, all)) !== s0) bad.push("version เก่าเขียนแล้ว");
      const prA = await preOf(pa, D("PX"), D("PXT")); mvOk(await moveSvc("oa", pa, D("PXT"), { now: addMs(MVNOW, 3 * 60_000) }), "(ก) ย้ายหลังรับเงิน"); bad.push(...(await movedProblems(pa, D("PX"), D("PXT"), prA)).map((x) => `ก ${x}`));
      if (num((await bk(pa.id)).paidSatang) !== paid0 + 10_000) bad.push("ก ยอดจ่าย");
      const prB = await preOf(pb, D("PX"), D("PXT")); mvOk(await moveSvc("oa", pb, D("PXT")), "(ข) ย้ายก่อนรับเงิน"); bad.push(...(await movedProblems(pb, D("PX"), D("PXT"), prB)).map((x) => `ข ${x}`));
      const pc = await pay(pb, 10_000, { now: addMs(MVNOW, HOUR), tender: "CASH", reference: null }); if (pc.ok !== true) bad.push(`ข เงินสดหลังย้าย: ${fmt(pc).slice(0, 80)}`);
      for (const x of [pa, pb]) { if ((await reqs(x.id)).length) bad.push(`${x.key} มีคำขอคืน`); for (const mm of await moneyInv(x.id)) bad.push(`${x.key} ${mm}`); }
      try { await seatInv(D("PX"), "dPX"); await seatInv(D("PXT"), "dPXT"); } catch (e) { bad.push(errMsg(e)); }
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-29", "[บริการ] D5 · C2: การจองที่งวดในตารางมี seq ต่อจากของเดิม (เปลี่ยนรอบปกติก่อนจ่าย ⇒ ตารางงวดออกใหม่) · งวด PAID (มัดจำ) + งวดคงเหลือจ่ายบางส่วนแล้ว OVERDUE (แถวตรง) → ร้านยกเลิก → ย้าย ⇒ snapshot ตรงตารางทุกงวด (จับคู่ตาม seq ที่เรียง) · งวด PAID คงวันเดิม · งวดคงเหลือ PARTLY_PAID วันใหม่", async () => {
      needMV(); await mkDep("D5a", "2027-06-14"); await mkDep("D5s", "2027-06-15"); await mkDep("D5t", "2027-06-16"); const b = await mkBk("D5b", "D5a"); MVB.D5b = b;
      const ln = lineOf(D("D5s"), "PR", 1); const qt = V(await call("quoteTrips", staff({ now: addMs(NOW0, HOUR) }), { lines: [ln] }, {}), "quote");
      V(await call("changeTripBooking", staff({ now: addMs(NOW0, HOUR) }), { bookingId: b.id, expectedVersion: num((await bk(b.id)).version), line: ln, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: `d5${hex(6)}` }, {}), "เปลี่ยนรอบก่อนจ่าย");
      const live = (await dues(b.id)).filter((d) => d.status !== "CANCELLED").sort((x, y) => num(x.seq) - num(y.seq)); ok(live.length === 2, `ฟิกซ์เจอร์: งวดใช้งาน ${fmt(live.map((d) => [d.seq, d.status]))}`);
      await payOk(b, num(live[0]?.amountSatang), addMs(NOW0, 2 * HOUR)); await payOk(b, 20_000, addMs(NOW0, 3 * HOUR));
      await pool.query(`UPDATE "TripPaymentDue" SET status = 'OVERDUE' WHERE id = $1`, [live[1]?.id]); // แถวตรง: งวดคงเหลือจ่ายบางส่วนแล้วเลยกำหนด
      const st0 = (await dues(b.id)).filter((d) => d.status !== "CANCELLED").map((d) => `${d.seq}:${d.status}:${num(d.paidSatang) > 0}`).join(); ok(/:PAID:true,.*:OVERDUE:true/.test(st0), `ฟิกซ์เจอร์ งวด ${st0}`);
      const seqNote = `seq ตาราง ${(await dues(b.id)).map((d) => d.seq).join("/")} · snapshot ${asArr(asRec((await bk(b.id)).policySnapshot)?.paymentSchedule).map((x) => x.seq).join("/")}`;
      V(await cancelSvc("oa", D("D5s"), { confirm: 1 }), "ยกเลิก dD5s"); const pre = await preOf(b, D("D5s"), D("D5t")); mvOk(await moveSvc("oa", b, D("D5t")), "ย้าย D5b");
      const bad = await movedProblems(b, D("D5s"), D("D5t"), pre); const after = (await dues(b.id)).filter((d) => d.status !== "CANCELLED").sort((x, y) => num(x.seq) - num(y.seq));
      if (after[1]?.status !== "PARTLY_PAID") bad.push(`งวดคงเหลือ ${after[1]?.status}`); if (isoOf(after[1]?.dueAt) === isoOf(live[1]?.dueAt)) bad.push("งวดคงเหลือวันครบไม่เปลี่ยน");
      ok(bad.length === 0, `${bad.join(" · ")} (${seqNote})`);
    });
    // ═══ ORACLE-EDIT T1.6a2 รอบ 4 (มติ a2-4 F1–F5 · a2-5) ═══
    await st("MV-30", "[บริการ+โค้ด] F1 F3: ตัวตรวจเบอร์/อีเมล (normalize) — note และ evidenceRef ที่มี ๐๘๑๒๓๔๕๖๗๘ · ０８１２３４５６７８ · 081/234/5678 · 081 ต่อ 2345678 · (081) 234 5678 · +66 81 234 5678 · x(at)gmail.com · x @ gmail . com · x[at]gmail[dot]com ⇒ ปฏิเสธ (note: CONSENT_NOTE_PII ช่อง consent.note · evidenceRef: VALIDATION ช่อง consent.evidenceRef) ไม่เขียน · ตัวควบคุม: note \"10.30 น. 2 คน\" + evidenceRef 202612021234 ⇒ ย้ายได้ (QC-EVID-b1 ผ่านที่ MV-3) · ข้อความ th/en เฉพาะเหตุ (PII · consentAt · วันครบ) + ป้ายช่อง note/evidenceRef มีจริงสองภาษา ไม่มีคำว่า \"ชื่อ\" ในข้อความปฏิเสธ", async () => {
      needMV(); const b = MB("Kpii"); const all = [D("K"), D("KT")]; const s0 = await stateOf(b, all); const bad: string[] = [];
      const BAD = ["๐๘๑๒๓๔๕๖๗๘", "０８１２３４５６７８", "081/234/5678", "081 ต่อ 2345678", "(081) 234 5678", "+66 81 234 5678", "x(at)gmail.com", "x @ gmail . com", "x[at]gmail[dot]com"];
      const fieldsOf2 = (r: Rec) => (asRec(r.details)?.fields as unknown[] | undefined) ?? [];
      for (const x of BAD) {
        const rn = await moveSvc("oa", b, D("KT"), { consent: consentOf(MVNOW, { note: `ลูกค้ายินยอม ติดต่อ ${x}` }) }); if (notYet(rn)) nb("MOVE_NOT_AVAILABLE_YET");
        if (!(rn.ok === false && tags(rn).includes("CONSENT_NOTE_PII") && fieldsOf2(rn).includes("consent.note"))) bad.push(`note "${x}": ${fmt(rn).slice(0, 90)}`);
        const re = await moveSvc("oa", b, D("KT"), { consent: consentOf(MVNOW, { evidenceRef: x }) });
        if (!(re.ok === false && tags(re)[0] === "VALIDATION" && fieldsOf2(re).includes("consent.evidenceRef"))) bad.push(`evidenceRef "${x}": ${fmt(re).slice(0, 90)}`);
      }
      if ((await stateOf(b, all)) !== s0) bad.push("ถูกปฏิเสธแล้วยังเขียน");
      const pre = await preOf(b, D("K"), D("KT")); const okR = await moveSvc("oa", b, D("KT"), { consent: consentOf(MVNOW, { note: "ลูกค้ายินยอม นัด 10.30 น. 2 คน", evidenceRef: "202612021234" }) });
      if (okR.ok !== true) bad.push(`ตัวควบคุม (10.30 น. 2 คน · 202612021234): ${fmt(okR).slice(0, 120)}`); else { bad.push(...(await movedProblems(b, D("K"), D("KT"), pre))); const c = asRec((await outOf(b)).consent) ?? {}; if (c.evidenceRef !== "202612021234") bad.push(`evidenceRef ที่เก็บ ${c.evidenceRef}`); }
      // ข้อความเฉพาะเหตุ (ชื่อคีย์ไม่ตรึง): PII แยกสองข้อความ (note / evidenceRef · คีย์ depCancel.* ที่มี pii) · consentAt / วันครบ = คีย์ depCancel.* ที่ลงท้ายด้วยรหัส · ทุกคีย์มี en ไม่มีอักษรไทย · th ไม่มีคำว่า "ชื่อ"
      const piiK = Object.keys(fth).filter((k) => k.startsWith("depCancel.") && /pii/i.test(k)); const atK = Object.keys(fth).filter((k) => k.startsWith("depCancel.") && k.endsWith(".CONSENT_AT_INVALID")); const dueK = Object.keys(fth).filter((k) => k.startsWith("depCancel.") && k.endsWith(".BALANCE_DUE_AT_INVALID"));
      if (new Set(piiK.map((k) => fth[k])).size < 2) bad.push(`ข้อความ PII ต้องแยก note/evidenceRef (${piiK.join(",")})`); if (!atK.length) bad.push("ไม่มีข้อความ CONSENT_AT_INVALID"); if (!dueK.length) bad.push("ไม่มีข้อความ BALANCE_DUE_AT_INVALID");
      for (const k of [...piiK, ...atK, ...dueK]) { if (!fen[k] || THAI.test(fen[k] ?? "")) bad.push(`${k}: en ขาด/มีอักษรไทย`); if (/ชื่อ/.test(fth[k] ?? "")) bad.push(`${k}: ข้อความปฏิเสธมีคำว่า ชื่อ`); }
      if (new Set([...piiK, atK[0], dueK[0]].map((k) => fth[k ?? ""])).size !== piiK.length + 2) bad.push("ข้อความแต่ละเหตุไม่แยกกัน");
      for (const f of ["consentNote", "consentEvidenceRef", "consentAt", "balanceDueAt"]) { const ks = Object.keys(fth).filter((k) => k.startsWith("depCancel.") && k.endsWith(`.${f}`)); if (!ks.length || ks.some((k) => !fen[k] || THAI.test(fen[k] ?? ""))) bad.push(`ป้ายช่อง ${f} th/en`); }
      ok(bad.length === 0, bad.slice(0, 8).join(" · "));
    });
    await st("MV-31", "[บริการ+หน้า] F4: รอบ dF4s ร้านยกเลิก ณ 12:00:40 (เวลาร้าน) · ลิ้นชัก F4b แสดงเวลาที่ร้านยกเลิก \"12:00\" และช่อง consentAt มี min = 2027-04-15T12:00 และไม่มี max (K1 · ORACLE-EDIT รอบ 5) · consentAt 11:59:59 (นาทีก่อนหน้า) ⇒ VALIDATION CONSENT_AT_INVALID ช่อง consent.at ไม่เขียน · K1: at = เวลาบริการ + 1 นาที (อนาคต) ⇒ VALIDATION CONSENT_AT_INVALID ช่อง consent.at ไม่เขียน และจอแปลงเป็นช่อง consentAt · 12:00:00 และ 12:00:30 (นาทีเดียวกัน ก่อนวินาทีที่ยกเลิก) ⇒ ย้ายได้", async () => {
      needMV(); const a = MB("F4a"), b = MB("F4b"); const bad: string[] = []; eq(isoOf((await depRow(D("F4s"))).cancelledAt), addMs(NOW, 40_000).toISOString(), "ฟิกซ์เจอร์ เวลายกเลิก");
      for (const L of ["th", "en"] as const) { const h = await drawerAt("oa", b, MVNOW, L); if (!has(h, "trips-bk-resolve-move")) { if (!A2_BUILT) nb("ไม่มีฟอร์มย้าย"); bad.push(`${L}: ไม่มีฟอร์มย้าย`); continue; }
        const frag = byTestid(h, "trips-bk-resolve-move"); const inp = /<input\b[^>]*name="consentAt"[^>]*>/.exec(frag)?.[0] ?? "";
        if (!/\smin="2027-04-15T12:00"/.test(inp) || /\smax=/.test(inp)) bad.push(`${L}: ช่อง consentAt ${inp.slice(0, 160)}`); if (!unent(frag).includes("12:00")) bad.push(`${L}: ไม่แสดงเวลาที่ร้านยกเลิก 12:00`); }
      const all = [D("F4s"), D("F4t")]; const s0 = await stateOf(b, all);
      const r0 = await moveSvc("oa", b, D("F4t"), { consent: consentOf(MVNOW, { at: "2027-04-15T04:59:59.000Z" }) }); if (notYet(r0)) nb("MOVE_NOT_AVAILABLE_YET");
      if (!(r0.ok === false && tags(r0).includes("CONSENT_AT_INVALID") && ((asRec(r0.details)?.fields as unknown[] | undefined) ?? []).includes("consent.at"))) bad.push(`นาทีก่อนหน้า: ${fmt(r0).slice(0, 100)}`); if ((await stateOf(b, all)) !== s0) bad.push("นาทีก่อนหน้าเขียนแล้ว");
      // ORACLE-EDIT รอบ 5 (มติ a2-6 K1): ช่องไม่มี max แล้ว ⇒ เซิร์ฟเวอร์เป็นผู้ตัดสินอนาคต — at = MVNOW + 1 นาที (บริการรันที่ MVNOW) ⇒ CONSENT_AT_INVALID ช่อง consent.at · ไม่เขียน · resolveFailureOf ⇒ ช่องฟอร์ม consentAt
      const rF = await moveSvc("oa", b, D("F4t"), { consent: consentOf(MVNOW, { at: addMs(MVNOW, 60_000).toISOString() }) });
      if (!(rF.ok === false && tags(rF)[0] === "VALIDATION" && tags(rF).includes("CONSENT_AT_INVALID") && ((asRec(rF.details)?.fields as unknown[] | undefined) ?? []).includes("consent.at"))) bad.push(`K1 อนาคต 1 นาที: ${fmt(rF).slice(0, 100)}`); if ((await stateOf(b, all)) !== s0) bad.push("K1 อนาคตเขียนแล้ว");
      const rfo = (await tryImport("@/lib/modules/trips/cancel-departure-core")).mod?.resolveFailureOf as AnyFn | undefined; const mF = typeof rfo === "function" ? asRec(rfo(rF)) ?? {} : {}; if (mF.reason !== "CONSENT_AT_INVALID" || mF.field !== "consentAt") bad.push(`K1 จอ: ${fmt(mF)}`);
      for (const [x, at] of [[a, "2027-04-15T05:00:00.000Z"], [b, "2027-04-15T05:00:30.000Z"]] as const) { const r = await moveSvc("oa", x, D("F4t"), { consent: consentOf(MVNOW, { at }) }); if (r.ok !== true) bad.push(`${x.key} at ${at}: ${fmt(r).slice(0, 100)}`); }
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("MV-32", "[หน้า+โค้ด] F5 F2: VM movedByShop = true เฉพาะการจองที่มีแถวผล MOVED (m2b · Np2 จริง · cq เท็จ) · ลิ้นชัก m2b (ย้ายแล้ว + งวด OVERDUE · cancelChoice = null) แสดง trips-bk-moved-overdue th/en (ไม่มีอักษรไทยใน en · ไม่มี อัตโนมัติ/automatic) · ไม่แสดงเมื่อย้ายแล้วแต่ไม่เลยกำหนด (Np2) หรือเลยกำหนดแต่ไม่ได้ย้าย (cq) · F2: trips-bk-depcancel-lost อยู่ในคอมโพเนนต์เดียวกับป้ายนี้ที่ BookingDrawer ติดตั้ง (นอกก้อน cancelChoice) + ข้อความ th/en", async () => {
      needMV(); const bad: string[] = []; const vmOf = async (tag: string, x: Bk) => { const r = await call("loadBookingDetailVM", tc(tag), { unitId: x.unit, bookingId: x.id }, { now: MVNOW }); ok(r.ok === true, `VM ${x.key}: ${fmt(r)}`); return asRec(r.vm) ?? {}; };
      const m = MB("m2b"), np = MB("Np2"), cq = MB("cq"); needMoved((await outOf(m)).choice === "MOVED", "m2b ยังไม่ถูกย้าย");
      ok((await dues(m.id)).some((d) => d.status === "OVERDUE") && (await dues(cq.id)).some((d) => d.status === "OVERDUE"), `ฟิกซ์เจอร์: งวด OVERDUE ของ m2b/cq ${fmt([(await dues(m.id)).map((d) => d.status), (await dues(cq.id)).map((d) => d.status)])}`);
      const vm = await vmOf("od", m); if (vm.movedByShop !== true) bad.push(`m2b movedByShop ${String(vm.movedByShop)}`); if (vm.cancelChoice !== null) bad.push("m2b cancelChoice ไม่ใช่ null");
      if ((await vmOf("oa", np)).movedByShop !== true) bad.push("Np2 movedByShop ไม่จริง"); if ((await vmOf("od", cq)).movedByShop !== false) bad.push("cq movedByShop ไม่เท็จ");
      for (const L of ["th", "en"] as const) {
        const h = await drawerAt("od", m, MVNOW, L); const tx = unent(byTestid(h, "trips-bk-moved-overdue"));
        if (!tx) bad.push(`${L}: m2b ไม่มี trips-bk-moved-overdue`); if (L === "en" && THAI.test(tx)) bad.push("en มีอักษรไทย"); if (/อัตโนมัติ|automatic/i.test(tx)) bad.push(`${L}: อัตโนมัติ`);
        if (has(await drawerAt("oa", np, MVNOW, L), "trips-bk-moved-overdue")) bad.push(`${L}: Np2 (ไม่เลยกำหนด) มีป้าย`); if (has(await drawerAt("od", cq, MVNOW, L), "trips-bk-moved-overdue")) bad.push(`${L}: cq (ไม่ได้ย้าย) มีป้าย`);
      }
      const compFile = readdirSync(join(ROOT, COMP)).filter((n) => /^DepartureCancel\w*\.tsx$/.test(n)).map((n) => `${COMP}/${n}`).find((f) => read(f).includes('"trips-bk-depcancel-lost"'));
      if (!compFile) bad.push("ไม่มี trips-bk-depcancel-lost ในคอมโพเนนต์ DepartureCancel*"); else {
        const src = stripComments(read(compFile)); const fnName = [...src.matchAll(/export function (\w+)\s*\(/g)].map((x) => x[1] ?? "").find((n) => { const bdy = fnBody(src, n); return bdy.includes('"trips-bk-depcancel-lost"') && bdy.includes('"trips-bk-moved-overdue"'); });
        if (!fnName) bad.push("ป้ายฝั่งแพ้ไม่อยู่ในคอมโพเนนต์เดียวกับป้ายย้ายแล้วเลยกำหนด"); else if (!new RegExp(`<${fnName}\\b`).test(stripComments(read(`${COMP}/BookingDrawer.tsx`)))) bad.push(`BookingDrawer ไม่ติดตั้ง ${fnName}`);
      }
      const lostK = Object.keys(fth).find((k) => k.startsWith("depCancel.") && /อีกหน้าจอ/.test(fth[k] ?? "")); if (!lostK || !fen[lostK] || THAI.test(fen[lostK] ?? "")) bad.push(`ข้อความฝั่งแพ้ th/en (${lostK})`);
      ok(bad.length === 0, bad.join(" · "));
    });
    // ═══ ORACLE-EDIT T1.6a2 รอบ 5 (มติ a2-6 K1–K5 · K1 อยู่ใน MV-31 · K2 อยู่ใน MV-8) ═══
    let k5Res: Rec[] = []; // ผลบริการของ evidenceRef ทั่วไป/เบอร์ (เก็บใน MV-33 ก่อน K4p ถูกย้าย · ตรวจใน MV-34)
    await st("MV-33", "[บริการ+บริสุทธิ์] K4: note ที่หลุดตัวตรวจในรอบนักล่า (สตริงตรงตัว: 081␣ZWSP␣234␣ZWSP␣5678 · somchai@gmail[.]com · เลขอาราบิก-อินดิก ٠٨١٢٣٤٥٦٧٨ · somchai (at) gmail [.] com) + ZWNJ ZWJ U+2060 FEFF ระหว่างเลข + เลขอาราบิก-อินดิกขยาย ۰۸۱۲۳۴۵۶۷۸ + (.) + เลขอ้างอิง 12 หลักใน note ⇒ CONSENT_NOTE_PII ช่อง consent.note ไม่เขียน · evidenceRef เบอร์มี ZWSP / เลขอาราบิก-อินดิก ⇒ VALIDATION ช่อง consent.evidenceRef · ตัวควบคุม: ประโยคไทยธรรมดา (รวม ZWSP ตัดคำ) + เลขสั้น < 9 หลัก ⇒ consentNoteHasPii เท็จ · evidenceRefHasPii(202612021234) เท็จ · ย้าย K4p ด้วย note ไทยมี ZWSP + เลข 8 หลัก และ evidenceRef 202612021234 ⇒ ok", async () => {
      needMV(); const b = MB("K4p"); const all = [D("K4"), D("K4T")]; const s0 = await stateOf(b, all); const bad: string[] = []; const fieldsOf3 = (r: Rec) => (asRec(r.details)?.fields as unknown[] | undefined) ?? [];
      const NOTE_BAD = ["โทร 081​234​5678 ยินยอม", "ส่ง somchai@gmail[.]com ยินยอม", "โทร ٠٨١٢٣٤٥٦٧٨ ยินยอม", "ส่ง somchai (at) gmail [.] com ยินยอม", // สตริงของนักล่า (scratchpad/hunter-t1.6a2-r2/f1.mjs PROBE-*)
        "โทร 081‌234‌5678 ยินยอม", "โทร 081‍234‍5678 ยินยอม", "โทร 081⁠234⁠5678 ยินยอม", "โทร 081﻿234﻿5678 ยินยอม", "โทร 0​8‌1‍2⁠3﻿4​5​6​7​8 ยินยอม",
        "โทร ۰۸۱۲۳۴۵۶۷۸ ยินยอม", "โทร ٠٨١-٢٣٤-٥٦٧٨ ยินยอม", "ส่ง somchai@gmail(.)com ยินยอม", "ส่ง somchai [at] gmail (.) com ยินยอม", "สลิปเลขที่ 202612021234 ยินยอม"];
      for (const x of NOTE_BAD) { const r = await moveSvc("oa", b, D("K4T"), { consent: consentOf(MVNOW, { note: x }) }); if (notYet(r)) nb("MOVE_NOT_AVAILABLE_YET");
        if (!(r.ok === false && tags(r).includes("CONSENT_NOTE_PII") && fieldsOf3(r).includes("consent.note"))) bad.push(`note ${JSON.stringify(x)}: ${fmt(r).slice(0, 90)}`); }
      for (const x of ["081​234​5678", "٠٨١٢٣٤٥٦٧٨", "۰۸۱۲۳۴۵۶۷۸", "somchai@gmail[.]com"]) { const r = await moveSvc("oa", b, D("K4T"), { consent: consentOf(MVNOW, { evidenceRef: x }) });
        if (!(r.ok === false && tags(r)[0] === "VALIDATION" && fieldsOf3(r).includes("consent.evidenceRef"))) bad.push(`evidenceRef ${JSON.stringify(x)}: ${fmt(r).slice(0, 90)}`); }
      k5Res = [await moveSvc("oa", b, D("K4T"), { consent: consentOf(MVNOW, { evidenceRef: "SLIP#2027" }) }), await moveSvc("oa", b, D("K4T"), { consent: consentOf(MVNOW, { evidenceRef: "0812345678" }) })];
      if ((await stateOf(b, all)) !== s0) bad.push("ถูกปฏิเสธแล้วยังเขียน");
      const core = (await tryImport("@/lib/modules/trips/cancel-departure-core")).mod ?? {}; const nH = core.consentNoteHasPii as AnyFn | undefined, eH = core.evidenceRefHasPii as AnyFn | undefined;
      if (typeof nH !== "function" || typeof eH !== "function") bad.push("ไม่มี consentNoteHasPii/evidenceRefHasPii"); else {
        const NOTE_OK = ["ลูกค้ายินยอมทางโทรศัพท์ ไปรอบ 22 ม.ค.", "ลูกค้า​ยินยอม​ย้ายรอบ 2 คน", "ลูกค้าโทรมาตอน 10.30 น. ยืนยันย้าย 2 คน", "โอนมัดจำแล้ว 12,345,678 บาท", "รหัสจอง 12345678", "สลิป ٨٧٦٥٤٣٢١", "นัดที่ท่าเรือ ๐๗.๓๐ น. ห้อง ๑๒๐๔"];
        for (const x of NOTE_OK) if (nH(x) !== false) bad.push(`ตัวควบคุม note ${JSON.stringify(x)} ถูกจับ`);
        for (const x of ["202612021234", "QC-EVID-K4", "LINE-CHAT/2027.04_ok 15"]) if (eH(x) !== false) bad.push(`ตัวควบคุม evidenceRef ${x} ถูกจับ`);
        for (const x of NOTE_BAD) if (nH(x) !== true) bad.push(`บริสุทธิ์ note ${JSON.stringify(x)} ไม่ถูกจับ`);
      }
      const pre = await preOf(b, D("K4"), D("K4T")); const okR = await moveSvc("oa", b, D("K4T"), { consent: consentOf(MVNOW, { note: "ลูกค้า​ยินยอม​ย้ายรอบ 2 คน รหัสจอง 12345678", evidenceRef: "202612021234" }) });
      if (okR.ok !== true) bad.push(`ตัวควบคุมบริการ: ${fmt(okR).slice(0, 120)}`); else { bad.push(...(await movedProblems(b, D("K4"), D("K4T"), pre))); const c = asRec((await outOf(b)).consent) ?? {}; if (c.evidenceRef !== "202612021234") bad.push(`evidenceRef ที่เก็บ ${c.evidenceRef}`); }
      ok(bad.length === 0, bad.slice(0, 8).join(" · "));
    });
    await st("MV-34", "[ข้อความ+โค้ด] K3 K5: ข้อความ PII ของ note (คีย์ depCancel.* ที่มี pii + note) บอกให้ใส่เลขอ้างอิงหลักฐานในช่องเลขอ้างอิง (th: เลขอ้างอิง + ช่อง · en: evidence reference + field · en ไม่มีอักษรไทย) · ข้อความ evidenceRef ทั่วไป (คีย์ depCancel.* ที่ไม่ใช่ pii และไม่ใช่ป้ายช่อง ซึ่งจอใช้เมื่อช่อง consentEvidenceRef) บอกอักขระที่ใช้ได้ A–Z a–z 0–9 เว้นวรรค . _ / - (th/en) · จอเลือกข้อความทั่วไปเฉพาะเมื่อไม่มีเหตุเฉพาะ (หลังทาง reason/PII) · บริการ (K4p ใน MV-33 ก่อนย้าย): evidenceRef SLIP#2027 ⇒ ไม่มีเหตุเฉพาะ ช่อง consentEvidenceRef · 0812345678 ⇒ เหตุ CONSENT_NOTE_PII", async () => {
      needMV(); const bad: string[] = [];
      const noteK = Object.keys(fth).filter((k) => k.startsWith("depCancel.") && /pii/i.test(k) && /note/i.test(k));
      if (noteK.length !== 1) bad.push(`คีย์ PII ของ note ${noteK.join(",")}`);
      for (const k of noteK) { const th = fth[k] ?? "", en = fen[k] ?? ""; if (!/เลขอ้างอิง/.test(th) || !/ช่อง/.test(th) || !/ใส่/.test(th)) bad.push(`K3 th ${k}: ${th}`); if (!/evidence reference/i.test(en) || !/field/i.test(en) || THAI.test(en)) bad.push(`K3 en ${k}: ${en}`); }
      const src = stripComments(read(`${COMP}/DepartureCancelMove.tsx`)); const errFn = /const errOf\s*=[\s\S]*?\n {2}\};/.exec(src)?.[0] ?? "";
      if (!errFn) bad.push("ไม่พบ errOf ในจอ"); const genM = /if \(field === "consentEvidenceRef"\) return \{ text: t\("([^"]+)"\)/.exec(errFn); const genK = genM?.[1] ?? "";
      if (!genK) bad.push("จอไม่มีทางข้อความทั่วไปของ consentEvidenceRef"); else {
        const th = fth[genK] ?? "", en = fen[genK] ?? ""; if (/pii/i.test(genK)) bad.push(`ข้อความทั่วไปใช้คีย์ PII ${genK}`);
        const chars = (s: string) => /A[–-]Z/.test(s) && /a[–-]z/.test(s) && /0[–-]9/.test(s) && /\.\s*_\s*\/\s*-/.test(s);
        if (!th || !chars(th) || !/เว้นวรรค/.test(th)) bad.push(`K5 th ${genK}: ${th}`); if (!en || !chars(en) || !/space/i.test(en) || THAI.test(en)) bad.push(`K5 en ${genK}: ${en}`);
        const iGen = errFn.indexOf(genM?.[0] ?? "\u0000"), iReason = errFn.search(/if \(reason\) return/), iPii = errFn.search(/if \(reason === "CONSENT_NOTE_PII"\)/);
        if (iReason < 0 || iPii < 0 || iGen < iReason || iGen < iPii) bad.push("ข้อความทั่วไปของ evidenceRef ไม่ได้อยู่หลังทางเหตุเฉพาะ");
      }
      const rfo = (await tryImport("@/lib/modules/trips/cancel-departure-core")).mod?.resolveFailureOf as AnyFn | undefined; const [g, p] = k5Res;
      if (typeof rfo !== "function" || !g || !p) bad.push("ไม่มี resolveFailureOf / ผลบริการจาก MV-33"); else {
        const mg = asRec(rfo(g)) ?? {}; if (g.ok !== false || mg.reason !== null || mg.field !== "consentEvidenceRef") bad.push(`SLIP#2027: ${fmt(g).slice(0, 80)} → ${fmt(mg)}`);
        const mp = asRec(rfo(p)) ?? {}; if (p.ok !== false || mp.reason !== "CONSENT_NOTE_PII" || mp.field !== "consentEvidenceRef") bad.push(`0812345678: ${fmt(p).slice(0, 80)} → ${fmt(mp)}`);
      }
      ok(bad.length === 0, bad.join(" · "));
    });
  });

  // ═══════════════ RC. กระทบยอด ═══════════════
  await gated("RC", "กระทบยอด dC (ใบ §4.6)", async () => {
    // ORACLE-EDIT T1.6a2 (มติ A10 · §4.6 [a2]): RC ปรับตามสภาพจริงของ b1/b9 — ย้ายแล้ว (MV-3/MV-5 · แถวผล MOVED) ⇒ ไม่คืน · ยังไม่ย้าย (a1 · a2 ยังไม่สร้าง) ⇒ คืนตามเดิม · การยืนยันว่า a2 ย้ายจริง = MV-25
    await st("RC-1", "[บริการ+ฐาน] ปิดที่เหลือ: resolve REFUND b1 b9 (เฉพาะที่ยังไม่ถูกย้าย) · execute ทุกคำขอ APPROVED ของ dC ⇒ ทุกแถวผล ≠ PENDING (REFUND 7 − ย้าย · MOVED ย้าย · NO_MONEY 1 · AGENCY_MONEY_HELD 1 = b4 [ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม) — เดิม NO_MONEY 2]) · ทุกการจองที่ไม่ย้าย CANCELLED ยกเว้น b4 (CONFIRMED paid 0) · refunded = paid (REFUND) · paid 0 (NO_MONEY) · ไม่มี RETAINED · b9 โปรโมชัน RELEASED (ย้ายแล้ว ⇒ ACTIVE)", async () => {
      needC(); const mvd = await movedOfC(); for (const k of ["b1", "b9"]) if (!mvd.has(B(k).id)) V(await resolveSvc("oa", B(k), "REFUND"), `REFUND ${k}`);
      for (const k of PENDING_KEYS) { const r = await flaggedOf(B(k)); if (r.status === "APPROVED") ok((await execute(B(k), r.id, { now: addMs(NOW, 4 * HOUR) })).ok === true, `execute ${k}`); }
      const rows = await outRows(D("C")); const cnt = (c: string) => rows.filter((r) => r.choice === c).length; const bad: string[] = [];
      if (cnt("REFUND") !== 7 - mvd.size || cnt("MOVED") !== mvd.size || cnt("NO_MONEY") !== 1 || cnt("AGENCY_MONEY_HELD") !== 1) /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): เดิม NO_MONEY 2 */ bad.push(`ผล ${fmt(rows.map((r) => r.choice))}`);
      for (const k of PENDING_KEYS) { const b = await bk(B(k).id); const nm = k === "b3"; if (k === "b4") { if (b.status !== "CONFIRMED" || num(b.paidSatang) !== 0 || (await outOf(B(k))).choice !== "AGENCY_MONEY_HELD") bad.push(`b4 ${b.status} ${b.paidSatang}`); continue; } /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): เดิม b4 = NO_MONEY CANCELLED */ if (mvd.has(B(k).id)) { if (b.status !== "PAID" || num(b.refundedSatang) !== 0 || b.departureId === D("C")) bad.push(`${k} ย้ายแล้วแต่ ${b.status} ${b.refundedSatang} ${b.departureId === D("C") ? "ยังอยู่ dC" : ""}`); continue; }
        if (b.status !== "CANCELLED" || (nm ? num(b.paidSatang) !== 0 : num(b.refundedSatang) !== num(b.paidSatang)) || (await evs(B(k).id, "RETAINED")).length) bad.push(`${k} ${b.status} ${b.paidSatang}/${b.refundedSatang}`); }
      if ((await q<Rec>(`SELECT status FROM "TripPromoRedemption" WHERE "bookingId" = $1`, [B("b9").id])).map((x) => x.status).join() !== (mvd.has(B("b9").id) ? "ACTIVE" : "RELEASED")) bad.push("b9 โปรโมชัน");
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("RC-2", "[ฐาน] ต่อรอบ dC: Σ เงินที่รับ = 2,808,000 = Σ REFUNDED + Σ เงินของการจองที่ย้าย (a1: คืนทั้งหมด · a2: ดู MV-25) · sold = 2 (b4 เอเจนซี่ยังถือที่ · ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม) — เดิม 0) · held/reserved = 0 · ค่าคงที่ที่นั่ง · ทุกการจองค่าคงที่เงิน", async () => {
      needC(); const ids = PENDING_KEYS.map((k) => B(k).id); const mvd = await movedOfC(); const mvPaid = (await q<{ p: number }>(`SELECT COALESCE(sum("paidSatang"),0)::int AS p FROM "TripBooking" WHERE id = ANY($1::text[])`, [[...mvd]]))[0]?.p ?? 0;
      const s = (await q<{ p: number; r: number }>(`SELECT sum("paidSatang")::int AS p, sum("refundedSatang")::int AS r FROM "TripBooking" WHERE id = ANY($1::text[])`, [ids]))[0];
      const rf = (await q<{ n: number }>(`SELECT COALESCE(sum("amountSatang"),0)::int AS n FROM "TripMoneyEvent" WHERE "bookingId" = ANY($1::text[]) AND kind = 'REFUNDED'`, [ids]))[0]?.n;
      const d = await depRow(D("C")); eq([s?.p, s?.r, rf, num(d.sold), num(d.held), num(d.reserved)], [HELD_AFTER_SLIP, HELD_AFTER_SLIP - mvPaid, HELD_AFTER_SLIP - mvPaid, 2, 0, 0], "กระทบยอด"); /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): sold 0 → 2 (b4) */
      await seatInv(D("C"), "dC"); for (const id of ids) eq(await moneyInv(id), [], `ค่าคงที่ ${id}`);
    });
    await st("RC-3", "[ฐาน] ทุกคำขอที่มีป้ายของ dC ที่ DONE: refundBp 10000 · fullRefund · ยอด = paid − refunded ณ ยื่น (= paid) · pt ของคำขอ = Σ pt ของใบรับ · ไม่มีคำเตือน OVER_REFUND", async () => {
      needC(); const bad: string[] = []; const mvd = await movedOfC();
      for (const k of PENDING_KEYS.filter((x) => x !== "b3" && x !== "b4" && !mvd.has(B(x).id))) {
        const r = await flaggedOf(B(k)); const c = asRec(r.computed) ?? {}; const rec = await evs(B(k).id, "RECEIVED"); const pt = rec.reduce((s, x) => s + num(x.passThroughSatang), 0), paid = rec.reduce((s, x) => s + num(x.amountSatang), 0);
        if (r.status !== "DONE" || num(c.refundBp) !== 10_000 || c.fullRefund !== true || num(r.amountSatang) !== paid || num(c.refundPassThroughSatang) !== pt || /OVER_REFUND/.test(fmt(c.warnings))) bad.push(`${k} ${fmt([r.status, c.refundBp, r.amountSatang, paid, c.refundPassThroughSatang, pt])}`);
      }
      ok(bad.length === 0, bad.join(" · "));
    });
  });


  // ORACLE-EDIT T1.6a2 (มติ A10): กระทบยอดต่อรอบของ a2 หลัง RC ปิดที่เหลือ (§4.6 [a2])
  await st("MV-25", "[ฐาน] กระทบยอด a2 (§4.6 [a2] · A10): b1 b9 แถวผล MOVED · ต่อการจอง paid = คืน + ค่าที่ย้าย (ย้าย ⇒ refunded 0) · ต่อรอบ dC: Σ เงินที่รับ 2,808,000 = คืน 1,613,000 + ย้าย 1,195,000 · sold dC 2 (b4 · ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม) — เดิม 0) · dT +3 จากก่อนกลุ่ม MV · ค่าคงที่ที่นั่ง/เงิน", async () => {
    needMV(); eq([2 * ONE + PROMO_B9, HELD_AFTER_SLIP - (2 * ONE + PROMO_B9)], [1_195_000, 1_613_000], "คิดมือ");
    const mvd = await movedOfC(); needMoved(mvd.has(B("b1").id) && mvd.has(B("b9").id) && mvd.size === 2, `แถวผล MOVED ของ dC ${mvd.size} (ต้อง b1 b9)`);
    const ids = PENDING_KEYS.map((k) => B(k).id); const s = (await q<{ p: number; r: number }>(`SELECT sum("paidSatang")::int AS p, sum("refundedSatang")::int AS r FROM "TripBooking" WHERE id = ANY($1::text[])`, [ids]))[0];
    const mvPaid = (await q<{ p: number; r: number }>(`SELECT sum("paidSatang")::int AS p, sum("refundedSatang")::int AS r FROM "TripBooking" WHERE id = ANY($1::text[])`, [[...mvd]]))[0];
    eq([s?.p, s?.r, mvPaid?.p, mvPaid?.r, num((await depRow(D("C"))).sold), num((await depRow(D("T"))).sold) - dTsold0], [2_808_000, 1_613_000, 1_195_000, 0, 2, 3], "กระทบยอด"); /* ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ · NO_MONEY/settleNoMoneyInTx/ย้าย ปฏิเสธ · งานเลยเส้นตายข้าม): sold dC 0 → 2 (b4) */
    await seatInv(D("C"), "dC"); await seatInv(D("T"), "dT"); for (const id of ids) eq(await moneyInv(id), [], `ค่าคงที่ ${id}`);
  });
  groupLine("MV");

  // ═══════════════ AC. action (ทางจริงของจอ) ═══════════════
  const CACT = await tryImport("@/lib/modules/trips/cancel-departure-actions");
  const DSA = await tryImport("@/lib/modules/trips/departure-screen-actions");
  const formOf = (o: Record<string, string | number>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, String(v)); return f; };
  const actCancel = (tag: string, fields: Record<string, string | number>) => runAction(CACT.mod?.cancelDepartureWithBookingsAction, tag, `/app/u/${SLUG_A}/trips/departures`, [SLUG_A, formOf(fields)]);
  const actResolve = (tag: string, fields: Record<string, string | number>) => runAction(CACT.mod?.resolveCancelledBookingAction, tag, `/app/u/${SLUG_A}/trips/bookings`, [SLUG_A, formOf(fields)]);
  const cancelFields = async (depId: string, o: Record<string, string | number> = {}) => ({ departureId: depId, kind: "EXTERNAL", reason: "คลื่นลมแรงทดสอบจอ", confirmBookings: 2, expectedVersion: num((await depRow(depId)).version), idempotencyKey: `ac${hex(6)}`, ...o });
  const resolveFields = async (b: Bk, choice: string, o: Record<string, string | number> = {}) => ({ bookingId: b.id, expectedVersion: num((await bk(b.id)).version), choice, idempotencyKey: `ar${hex(6)}`, ...o });
  const noMoney = (r: Rec) => !/\b(410000|4,100|4100)\b/.test(fmt(r));
  let AC: { dep: string; paid?: Bk; unpaid?: Bk } | null = null;
  await gated("AC", "server action ด้วย FormData (ใบ §5.3 §9)", async () => {
    await st("AC-1", "[action] cancelDepartureWithBookingsAction(slug, FormData) บนรอบ dAC (1 จ่าย + 1 ยังไม่จ่าย) โดย OWNER: ทุกฟิลด์ถูกอ่าน — confirmBookings 1 ⇒ BOOKINGS_CHANGED · expectedVersion เก่า ⇒ STATE_CONFLICT · kind SHOP_FAULT ⇒ cancelKind SHOP_FAULT · reason ลงรอบ · idempotencyKey ซ้ำ ⇒ replayed · ถ้าฟอร์ม trips-depcancel-dialog เรนเดอร์ฝั่งเซิร์ฟเวอร์ ชื่อช่องต้องเป็นชุด §9", async () => {
      // ORACLE-EDIT T1.6 รอบ 5 (F1ข): action ยกเลิกด้วยนาฬิกาจริง ⇒ ใบรับต้องอยู่ก่อนเวลาจริงด้วย (เดิมจอง/รับเงินด้วยนาฬิกาฉีด 2027 ⇒ ทุกใบรับดูเหมือน "หลังยกเลิก" ⇒ QUOTED)
      needFix(); { const real = Date.now(); miniN++; await mkDep("AC", ymdBkk(new Date(real + 40 * DAY)), { hm: "11:40" }); const P0 = await mkBk("ACp", "AC", { now: new Date(real - 20 * DAY) }); await payOk(P0, ONE, new Date(real - 20 * DAY + 60_000)); const U0 = await mkBk("ACu", "AC", { now: new Date(real - 20 * DAY) }); AC = { dep: D("AC"), paid: P0, unpaid: U0 }; }
      const dep = AC.dep;
      codeR(await actCancel("oa", await cancelFields(dep, { confirmBookings: 1 })), "STATE_CONFLICT", "confirmBookings", "BOOKINGS_CHANGED");
      codeR(await actCancel("oa", await cancelFields(dep, { expectedVersion: num((await depRow(dep)).version) - 1 })), "STATE_CONFLICT", "expectedVersion");
      const f = await cancelFields(dep, { kind: "SHOP_FAULT", reason: "เรือเสียทดสอบจอ" }); V(await actCancel("oa", f), "ยกเลิก"); const d = await depRow(dep);
      eq([d.status, d.cancelKind, d.cancelReason, (await outRows(dep)).length], ["CANCELLED", "SHOP_FAULT", "เรือเสียทดสอบจอ", 2], "รอบ");
      ok(replayedOf(await actCancel("oa", f)), "คีย์ซ้ำไม่ replayed");
      const h = await pageAt("departures", { dep: D("Q") }); const form = byTestid(h, "trips-depcancel-dialog");
      if (form) { const names = [...form.matchAll(/\sname="([^"]+)"/g)].map((m) => m[1]); const miss = ["kind", "reason", "confirmBookings", "expectedVersion", "idempotencyKey"].filter((n) => !names.includes(n)); ok(miss.length === 0, `ฟอร์มขาดช่อง ${miss.join(" ")}`); }
    });
    await st("AC-2", "[action] resolveCancelledBookingAction(slug, FormData): REFUND บนการจองจ่ายแล้วของ dAC ⇒ APPROVED 410,000 มีป้าย · NO_MONEY บนการจองยังไม่จ่าย ⇒ NO_MONEY · unitId ในฟอร์ม (หน่วยอื่น) ถูกทับด้วยหน่วยของ slug · MOVE ไม่มีปลายทาง/consent ⇒ VALIDATION (ORACLE-EDIT a2) · bookingId ของหน่วยอื่น ⇒ NOT_FOUND", async () => {
      needFix(); ok(AC?.paid && AC.unpaid, "AC-1 ไม่ผ่าน"); const P0 = AC?.paid as Bk, U0 = AC?.unpaid as Bk;
      codeR(await actResolve("oa", await resolveFields(P0, "MOVE")), "VALIDATION", "MOVE ไม่มีปลายทาง/consent"); // ORACLE-EDIT T1.6a2: เดิม MOVE_NOT_AVAILABLE_YET (a1)
      V(await actResolve("oa", await resolveFields(P0, "REFUND", { unitId: uA2 })), "REFUND"); const r = await flaggedOf(P0); eq([r.status, num(r.amountSatang), asRec(r.computed)?.path], ["APPROVED", ONE, "DEPARTURE_CANCEL"], "คำขอ");
      V(await actResolve("oa", await resolveFields(U0, "NO_MONEY")), "NO_MONEY"); eq([(await outOf(U0)).choice, (await bk(U0.id)).status], ["NO_MONEY", "CANCELLED"], "ไม่มีเงิน");
      codeR(await actResolve("oa", await resolveFields(B("x1"), "REFUND")), "NOT_FOUND", "หน่วยอื่น");
    });
    await st("AC-3", "[action] ผู้ไม่มีสิทธิ์ตาม §7 ⇒ { ok:false, code:\"FORBIDDEN\" } (ไม่ throw · ไม่มีตัวเลขเงิน) · ไม่เขียน: ยกเลิกรอบ none · view · st (มีแต่ departure.status) · req · cxl · resolve REFUND ด้วย cxl · NO_MONEY ด้วย req · ทั้งสองด้วย none", async () => {
      needFix(); const m = await mkMini("AC3"); const bad: string[] = [];
      for (const t of ["none", "view", "st", "req", "cxl"]) { const r = await actCancel(t, await cancelFields(m.dep)); if (r.ok !== false || r.code !== "FORBIDDEN" || !noMoney(r)) bad.push(`ยกเลิก ${t}: ${fmt(r).slice(0, 80)}`); }
      eq((await depRow(m.dep)).status, "OPEN", "รอบไม่เปลี่ยน"); V(await cancelSvc("oa", m.dep, { confirm: 2 }), "ยกเลิกด้วยบริการ");
      for (const [t, b, c] of [["cxl", m.paid, "REFUND"], ["req", m.unpaid, "NO_MONEY"], ["none", m.paid, "REFUND"], ["none", m.unpaid, "NO_MONEY"]] as const) { const r = await actResolve(t, await resolveFields(b as Bk, c)); if (r.ok !== false || r.code !== "FORBIDDEN" || !noMoney(r)) bad.push(`${c} ${t}: ${fmt(r).slice(0, 80)}`); }
      eq([bad, (await outRows(m.dep)).map((r) => r.choice)], [[], ["PENDING", "PENDING"]], "ไม่เขียน");
    });
    await st("AC-4", "[action] decideBelowMinAction (เดิม · departure-screen-actions.ts:37) CANCEL บนรอบต่ำกว่าขั้นต่ำที่มีคน (dM2): st (ผ่าน assertCan ของ action ด้วย departure.status) ⇒ FORBIDDEN ที่บริการ (N3) · ระดับ \"ทัวร์: ใช้งาน\" ⇒ FORBIDDEN · OWNER ⇒ ทางใหม่ kind MIN_NOT_MET + แถวผล", async () => {
      needFix(); const m = await mkMini("M2", { minPax: 8, unpaid: false });
      const lv = LEVELS.mod?.setStaffLevels; ok(typeof lv === "function", "ไม่มี setStaffLevels");
      const lr = asRec(await (lv as AnyFn)({ tenantId: tA, actorUserId: U.oa?.userId, membership: { role: "OWNER", unitAccess: ["*"], permissions: {} } }, U.use?.membershipId, { levels: { trips: "USE" } })) ?? {}; ok(lr.ok !== false, `setStaffLevels USE: ${fmt(lr)}`);
      const inp = async () => ({ departureId: m.dep, decision: "CANCEL", reason: "คนไม่ครบขั้นต่ำทดสอบ", confirmBookings: 1, expectedVersion: num((await depRow(m.dep)).version), idempotencyKey: `bm${hex(6)}` });
      const path = `/app/u/${SLUG_A}/trips/departures`; const bad: string[] = [];
      for (const t of ["st", "use"]) { const r = await runAction(DSA.mod?.decideBelowMinAction, t, path, [SLUG_A, await inp()]); if (!(r.ok !== true && (r.code === "FORBIDDEN" || /forbidden|ไม่มีสิทธิ์/i.test(String(r.e ?? ""))))) bad.push(`${t}: ${fmt(r).slice(0, 80)}`); }
      eq((await depRow(m.dep)).status, "OPEN", "ไม่เขียน");
      V(await runAction(DSA.mod?.decideBelowMinAction, "oa", path, [SLUG_A, await inp()]), "OWNER"); const d = await depRow(m.dep);
      eq([bad, d.status, d.cancelKind, (await outRows(m.dep)).length], [[], "CANCELLED", "MIN_NOT_MET", 1], "ผล");
    });
  });

  // ═══════════════ PG. หน้า ═══════════════
  await gated("PG", "จอ (ใบ §9)", async () => {
    await st("PG-1", "[หน้า] /trips/departures?dep=<รอบมีคน> เรนเดอร์จริง: ปุ่ม trips-dep-cancel-bookings เฉพาะผู้มีสิทธิ์ §7 (OWNER · sta · wild มี / st · req · cxl ไม่มี) · รอบว่างไม่มีปุ่มนี้", async () => {
      needFix(); const bad: string[] = []; const dep = D("Q");
      for (const [t, want] of [["oa", true], ["sta", true], ["wild", true], ["st", false]] as const) { const h = await pageAt("departures", { dep }, t).catch((e) => `THROW ${errMsg(e)}`); if (h.startsWith("THROW")) { bad.push(`${t}: ${h.slice(0, 80)}`); continue; } if (has(h, "trips-dep-cancel-bookings") !== want) bad.push(`${t} ปุ่ม ${!want}`); }
      if (has(await pageAt("departures", { dep: D("V2") }), "trips-dep-cancel-bookings")) bad.push("รอบว่าง/ยกเลิกแล้วมีปุ่ม");
      ok(bad.length === 0, bad.join(" · "));
    });
    // ORACLE-EDIT T1.6b1 ผู้เขียนข้อสอบรอบ 3 (มติ T1.6b รอบ 6 · Q2): ลิงก์ trips-depcancel-list ต้องมีเมื่อมีรายรอทางเลือก (แถวผล PENDING) ≥ 1 และต้องไม่มีเมื่อรอ 0
    //   dAC (หลัง AC-2/AC-3: กำลังคืน 1 · ไม่มีเงิน 1 ⇒ PENDING 0) ⇒ ไม่มีลิงก์ · dPG2 (ยกเลิกใหม่ 2 ราย PENDING) ⇒ มีลิงก์ไปหน้ารายการการจอง · จำนวน PENDING อ่านจากแถวผลจริง
    await st("PG-2", "[หน้า] รอบที่ร้านยกเลิก (dAC: กำลังคืน 1 · ไม่มีเงิน 1 · รอ 0) ?dep=dAC: trips-depcancel-status มีจำนวนและ \"฿4,100.00\" (ต้องโอน) · ไม่มีลิงก์ trips-depcancel-list (รอ 0) · รอบ dPG2 (รอ 2) มีลิงก์ไปหน้ารายการการจอง · ไม่มีปุ่ม trips-dep-cancel-bookings · th/en ไม่มีรหัสดิบ/อัตโนมัติ", async () => {
      needFix(); ok(AC?.dep, "AC-1 ไม่ผ่าน"); const bad: string[] = [];
      const pend = async (d: string) => (await outRows(d)).filter((o) => o.choice === "PENDING").length;
      const m2 = await mkMini("PG2"); V(await cancelSvc("oa", m2.dep, { confirm: 2 }), "ยกเลิก dPG2");
      const pAC = await pend(String(AC?.dep)), pPG2 = await pend(m2.dep); if (pAC !== 0 || pPG2 !== 2) bad.push(`ฟิกซ์เจอร์ PENDING dAC ${pAC} (คาด 0) · dPG2 ${pPG2} (คาด 2)`);
      for (const L of ["th", "en"] as const) {
        const h = await pageAt("departures", { dep: String(AC?.dep) }, "oa", L); const card = unent(byTestid(h, "trips-depcancel-status"));
        if (!card) { bad.push(`${L} ไม่มีการ์ด`); continue; } if (!card.includes("4,100.00")) bad.push(`${L} การ์ดไม่มียอดต้องโอน: "${card.slice(0, 80)}"`);
        if (has(h, "trips-depcancel-list")) bad.push(`${L} dAC รอ 0 แต่มีลิงก์ trips-depcancel-list`);
        const h2 = await pageAt("departures", { dep: m2.dep }, "oa", L); if (!has(h2, "trips-depcancel-status")) bad.push(`${L} dPG2 ไม่มีการ์ด`);
        const href = hrefOf(h2, "trips-depcancel-list"); if (!href || !new URL(href, "http://qc.local").pathname.endsWith("/trips/bookings")) bad.push(`${L} dPG2 รอ 2 ลิงก์ ${href}`);
        if (has(h, "trips-dep-cancel-bookings")) bad.push(`${L} ยังมีปุ่มยกเลิก`);
        for (const c of RAW_CODES) if (card.includes(c)) bad.push(`${L} รหัสดิบ ${c}`); if (/อัตโนมัติ|automatic/i.test(card)) bad.push(`${L} อัตโนมัติ`); if (L === "en" && THAI.test(card)) bad.push("en มีอักษรไทย");
      }
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("PG-3", "[หน้า] รายการการจอง: ลิงก์ตัวกรอง trips-bk-filter-cancel-pending และ trips-bk-filter-cancel-overdue · ตามลิงก์ pending ⇒ แสดงเลขจองของรอบที่ร้านยกเลิกที่ยังรอ (dPG 2 ใบ) ไม่แสดงการจองรอบปกติ (q1) · ตัวกรอง overdue (VM ณ เลยเส้นตาย) ⇒ มี / ก่อนเส้นตาย ⇒ ไม่มี", async () => {
      needFix(); const m = await mkMini("PG"); V(await cancelSvc("oa", m.dep, { confirm: 2 }), "ยกเลิก dPG"); const bad: string[] = [];
      const h = await pageAt("bookings", {}); const hp = hrefOf(h, "trips-bk-filter-cancel-pending"), ho = hrefOf(h, "trips-bk-filter-cancel-overdue"); ok(hp && ho, `ไม่มีลิงก์ตัวกรอง (${hp} · ${ho})`);
      const sp = (href: string) => Object.fromEntries(new URL(href, "http://qc.local").searchParams.entries());
      const hl = await pageAt("bookings", sp(String(hp))); const codes = [m.paid, m.unpaid].map((b) => (b as Bk).code);
      if (!codes.every((c) => hl.includes(c))) bad.push("ตัวกรองไม่แสดงการจองที่รอ"); if (hl.includes(B("q1").code)) bad.push("ตัวกรองแสดงการจองรอบปกติ");
      const KEYMAP: Record<string, string> = { p: "product", ch: "channel" }; const inp = Object.fromEntries(Object.entries(sp(String(ho))).map(([k, v]) => [KEYMAP[k] ?? k, v]));
      const dby = new Date(String((await depRow(m.dep)).cancelDecideBy)).getTime();
      const lst = async (now: Date) => { const r = await call("loadBookingListVM", tc("oa"), { unitId: uA, ...inp }, { now }); ok(r.ok === true, `loadBookingListVM ${fmt(r)}`); return JSON.stringify(r.vm); };
      if (!(await lst(new Date(dby + 60_000))).includes((m.paid as Bk).id)) bad.push("overdue หลังเส้นตายไม่มี"); if ((await lst(new Date(dby - 60_000))).includes((m.paid as Bk).id)) bad.push("overdue ก่อนเส้นตายมี");
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("PG-4", "[หน้า] ลิ้นชักการจองที่รอทางเลือก (BookingDrawer เรนเดอร์จริง th/en): จ่ายแล้ว ⇒ trips-bk-resolve-refund \"฿4,100.00\" ไม่มี close · ยังไม่จ่าย ⇒ trips-bk-resolve-close (name=choice value=NO_MONEY) ไม่มี refund · (ปุ่มย้าย = MV-23) · ผู้ไม่มี refund.request (cxl) ไม่มีปุ่มคืน · ไม่มีรหัสดิบ/อัตโนมัติ · อังกฤษไม่มีอักษรไทย", async () => {
      needFix(); const P0 = BK.PGp, U0 = BK.PGu; ok(P0 && U0, "PG-3 ไม่ผ่าน"); const bad: string[] = [];
      for (const L of ["th", "en"] as const) {
        const hp = await drawerAt("oa", P0 as Bk, NOW, L), hu = await drawerAt("oa", U0 as Bk, NOW, L);
        if (!has(hp, "trips-bk-resolve-refund") || !unent(byTestid(hp, "trips-bk-resolve-refund")).includes("4,100.00") || has(hp, "trips-bk-resolve-close")) bad.push(`${L} จ่ายแล้ว`);
        const close = byTestid(hu, "trips-bk-resolve-close"); if (!close || has(hu, "trips-bk-resolve-refund") || !(/name="choice"[^>]*value="NO_MONEY"|value="NO_MONEY"[^>]*name="choice"/.test(hu))) bad.push(`${L} ยังไม่จ่าย`);
        // ORACLE-EDIT T1.6a2: ตัดข้อย่อย "ไม่มี trips-bk-resolve-move (a1)" — ปุ่มย้ายตรวจที่ MV-23
        for (const x of [byTestid(hp, "trips-bk-resolve-refund"), close].map(unent)) { for (const c of RAW_CODES) if (x.includes(c)) bad.push(`${L} รหัสดิบ ${c}`); if (/อัตโนมัติ|automatic/i.test(x)) bad.push(`${L} อัตโนมัติ`); if (L === "en" && THAI.test(x)) bad.push("en ไทย"); }
      }
      if (has(await drawerAt("cxl", P0 as Bk, NOW), "trips-bk-resolve-refund")) bad.push("cxl เห็นปุ่มคืน");
      ok(bad.length === 0, [...new Set(bad)].join(" · "));
    });
    // ORACLE-EDIT T1.6 รอบ 3 (ข้อเบี่ยง 11 ของผู้สร้าง): ตัวกรองผ่านช่อง dep ของ URL เดิม — ตรวจผ่านหน้า bookings/page.tsx จริง (นาฬิกาจริง ⇒ รอบ PGO ยกเลิกด้วยนาฬิกาฉีดในอดีตจริงให้เลยเส้นตายแล้ว)
    await st("PG-5", "[หน้า] หน้า /trips/bookings เรนเดอร์จริงด้วย dep=cancel:pending&when=all ⇒ แสดงเลขจองที่รอของ dPG และ dPGO ไม่แสดง q1 · dep=cancel:overdue&when=all ⇒ แสดงของ dPGO (เส้นตายผ่านไปแล้วตามนาฬิกาจริง) ไม่แสดงของ dPG (เส้นตายยังไม่ถึง)", async () => {
      needFix(); ok(BK.PGp && BK.PGu, "PG-3 ไม่ผ่าน"); const real = Date.now(); const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(real + 10 * DAY));
      await mkDep("PGO", ymd, { hm: "15:00" }); const o1 = await mkBk("PGOp", "PGO", { now: new Date(real - 20 * DAY) }); await payOk(o1, ONE, new Date(real - 20 * DAY + 60_000)); const o2 = await mkBk("PGOu", "PGO", { now: new Date(real - 20 * DAY) });
      V(await cancelSvc("oa", D("PGO"), { confirm: 2, now: new Date(real - 10 * DAY) }), "ยกเลิก dPGO"); ok(new Date(String((await depRow(D("PGO"))).cancelDecideBy)).getTime() < real, "เส้นตาย dPGO ยังไม่ผ่าน");
      const pg = [BK.PGp, BK.PGu].map((x) => (x as Bk).code), po = [o1.code, o2.code]; const bad: string[] = [];
      const hp = await pageAt("bookings", { dep: "cancel:pending", when: "all" }), ho = await pageAt("bookings", { dep: "cancel:overdue", when: "all" });
      if (![...pg, ...po].every((c) => hp.includes(c))) bad.push(`pending ขาด ${[...pg, ...po].filter((c) => !hp.includes(c)).join(",")}`); if (hp.includes(B("q1").code)) bad.push("pending มี q1");
      if (!po.every((c) => ho.includes(c))) bad.push("overdue ไม่มี dPGO"); if (pg.some((c) => ho.includes(c))) bad.push("overdue มี dPG (ยังไม่เลยเส้นตาย)"); if (ho.includes(B("q1").code)) bad.push("overdue มี q1");
      ok(bad.length === 0, bad.join(" · "));
    });
    // ORACLE-EDIT T1.6 รอบ 6 (H1–H4 H6) — ชื่อที่ข้อสอบตรึง: trips-bk-depcancel-approve / trips-bk-depcancel-transfer = <form> ที่ช่องตรงกับ input ของ decideTripRefundAction / executeTripRefundAction · trips-bk-depcancel-state = ป้ายสถานะคำขอ
    let H1: { b: Bk; c: Bk; u: Bk } | null = null;
    await st("PG-6", "[หน้า+action] H1 อนุมัติในลิ้นชัก: คำขอติดป้าย QUOTED ⇒ ผู้มี refund.approve (sta) เห็นฟอร์ม trips-bk-depcancel-approve (ไม่มีช่องปรับยอด/หักเงิน · กุญแจกันซ้ำซ่อนไม่ว่าง · สองการเรนเดอร์คนละกุญแจ — H2) · ผู้ไม่มี (req) ไม่เห็น · ป้าย trips-bk-depcancel-state th มี \"รออนุมัติ\" · ส่งช่องของฟอร์มที่เรนเดอร์ให้ decideTripRefundAction จริง ⇒ APPROVED ยอดเต็ม refundBp 10000 · ป้ายเปลี่ยนเป็น \"อนุมัติแล้ว รอโอน\" · en สองป้ายต่างกันไม่มีอักษรไทย", async () => {
      needFix(); H1 = await mkQuotedMarked("HQ"); const b = H1.b; const bad: string[] = []; const now = new Date();
      const h1 = await drawerAt("sta", b, now), h2 = await drawerAt("sta", b, now), hr = await drawerAt("req", b, now); const f1 = byTestid(h1, "trips-bk-depcancel-approve");
      if (!/^<form\b/.test(f1)) bad.push("ไม่มีฟอร์มอนุมัติ"); const in1 = inputsOf(f1), in2 = inputsOf(byTestid(h2, "trips-bk-depcancel-approve"));
      if ("manualDeltaSatang" in in1 || "deductions" in in1 || "manualReason" in in1) bad.push(`มีช่องปรับยอด ${fmt(Object.keys(in1))}`); if (!in1.idempotencyKey || in1.idempotencyKey === in2.idempotencyKey) bad.push("กุญแจกันซ้ำ (H2)");
      if (has(hr, "trips-bk-depcancel-approve")) bad.push("req เห็นปุ่มอนุมัติ"); if (!unent(byTestid(h1, "trips-bk-depcancel-state")).includes("รออนุมัติ")) bad.push(`ป้าย QUOTED "${unent(byTestid(h1, "trips-bk-depcancel-state"))}"`);
      const enQ = unent(byTestid(await drawerAt("sta", b, now, "en"), "trips-bk-depcancel-state"));
      if (!bad.length) { const r = await actOf("decideTripRefundAction", "sta", in1); if (r.ok !== true) bad.push(`ส่งฟอร์ม: ${fmt(r).slice(0, 120)}`); }
      const rq = await flaggedOf(b); if (rq.status !== "APPROVED" || num(rq.amountSatang) !== num((await bk(b.id)).paidSatang) || num(asRec(rq.computed)?.refundBp) !== 10_000) bad.push(`หลังอนุมัติ ${fmt([rq.status, rq.amountSatang])}`);
      const ha = await drawerAt("sta", b, new Date()); if (!unent(byTestid(ha, "trips-bk-depcancel-state")).includes("อนุมัติแล้ว รอโอน")) bad.push(`ป้าย APPROVED "${unent(byTestid(ha, "trips-bk-depcancel-state"))}"`);
      const enA = unent(byTestid(await drawerAt("sta", b, new Date(), "en"), "trips-bk-depcancel-state")); if (!enQ || !enA || enQ === enA || THAI.test(enQ + enA)) bad.push(`en ${fmt([enQ, enA])}`);
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("PG-7", "[หน้า+action] H1 บันทึกโอนคืนในลิ้นชัก: คำขอติดป้าย APPROVED (จาก PG-6) ณ เวลาอนุมัติ + 4 วัน ⇒ ผู้มีสิทธิ์ execute (exe) เห็นฟอร์ม trips-bk-depcancel-transfer · req ไม่เห็น · คำเตือน 3 วันอยู่ในก้อนเดียวกับฟอร์มและไม่อ้าง \"ส่วนคืนเงิน\" ที่ไม่มีอยู่ · ส่งช่องของฟอร์มให้ executeTripRefundAction จริง ⇒ DONE · REFUNDED = ยอดจ่าย · pt = Σ pt ของใบรับ", async () => {
      needFix(); ok(H1, "PG-6 ไม่ผ่าน"); const b = (H1 as { b: Bk }).b; const bad: string[] = []; const at = new Date(Date.now() + 4 * DAY);
      const h = await drawerAt("exe", b, at); const sec = byTestid(h, "trips-bk-depcancel"); const f = byTestid(sec, "trips-bk-depcancel-transfer");
      if (!/^<form\b/.test(f)) bad.push("ไม่มีฟอร์มบันทึกโอนในก้อน"); if (has(await drawerAt("req", b, at), "trips-bk-depcancel-transfer")) bad.push("req เห็นปุ่มโอน");
      const w = unent(byTestid(sec, "trips-bk-refund-transfer-due")); if (!w) bad.push("ไม่มีคำเตือนในก้อน"); else if (/ส่วนคืนเงิน|refund section/i.test(w)) bad.push(`คำเตือนอ้างส่วนที่ไม่มี "${w}"`);
      if (!bad.length) { const r = await actOf("executeTripRefundAction", "exe", inputsOf(f)); if (r.ok !== true) bad.push(`ส่งฟอร์ม: ${fmt(r).slice(0, 120)}`); }
      const rec = await evs(b.id, "RECEIVED"), rf = await evs(b.id, "REFUNDED"); const sm = (a: Rec[], k: string) => a.reduce((x, y) => x + num(y[k]), 0);
      eq([bad, (await flaggedOf(b)).status, sm(rf, "amountSatang"), sm(rf, "passThroughSatang")], [[], "DONE", sm(rec, "amountSatang"), sm(rec, "passThroughSatang")], "โอนคืน");
    });
    await st("PG-8", "[หน้า] H1 H6 การ์ดสถานะของรอบ (รอบเล็ก HC: b QUOTED มัดจำ + สลิป 50,000 · c APPROVED 410,000 · u ปิดไม่มีเงิน) ⇒ trips-depcancel-status แยก \"รออนุมัติ ฿(มัดจำ+500)\" กับ \"ต้องโอน ฿4,100.00\" · มี \"ปิดแบบไม่มีเงิน 1\" · ไม่มี \"ย้ายแล้ว\" (th) · en ไม่มี Moved — นอกบล็อก trips-depcancel-recon (ORACLE-EDIT T1.6b1 ข.5)", async () => {
      needFix(); const M = await mkQuotedMarked("HC"); V(await resolveSvc("oa", M.u, "NO_MONEY", { now: new Date() }), "ปิด u"); const bad: string[] = [];
      const x = num((await flaggedOf(M.b)).amountSatang); const baht = (n: number) => (n / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const st0 = byTestid(await pageAt("departures", { dep: M.b.dep }), "trips-depcancel-status"), st1 = byTestid(await pageAt("departures", { dep: M.b.dep }, "oa", "en"), "trips-depcancel-status");
      const th0 = unent(st0), en0 = unent(st1);
      const outRecon = (h: string) => { const r = byTestid(h, "trips-depcancel-recon"); return unent(r ? h.replace(r, "") : h); }; // ORACLE-EDIT T1.6b1 รอบ 1 (ข.5 · มติรอบ 3): บรรทัดกระทบยอด §6.2 มี "moved to another departure ฿x" ตามใบ b ⇒ คำ ย้ายแล้ว/Moved ตรวจเฉพาะนอกบล็อกนี้
      if (!/รออนุมัติ/.test(th0) || !th0.includes(baht(x)) || !th0.includes("4,100.00")) bad.push(`ยอดแยก (รออนุมัติ ${baht(x)} · ต้องโอน 4,100.00): "${th0}"`);
      if (!/ปิดแบบไม่มีเงิน\s*1/.test(th0)) bad.push("ไม่มี ปิดแบบไม่มีเงิน 1"); if (/ย้ายแล้ว/.test(outRecon(st0)) || /Moved/i.test(outRecon(st1))) bad.push("ยังมี ย้ายแล้ว/Moved (นอกบล็อกกระทบยอด)");
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("PG-9", "[หน้า] H3 ลิ้นชักการจองที่มียอดค้างบนรอบที่ร้านยกเลิก ⇒ ไม่มีปุ่ม QR (trips-bk-qr) · ตัวควบคุม: การจองยังไม่จ่ายบนรอบปกติมี trips-bk-qr · (ทางเลือกช่องทางในกล่องรับเงิน + ช่องเลขอ้างอิงบังคับ = ด่านภาพ/กดจริง)", async () => {
      needFix(); const m = await mkMini("H3", { paid: false }); const ctl = await mkMini("H3c", { paid: false }); V(await cancelSvc("oa", m.dep, { confirm: 1 }), "ยกเลิก H3");
      eq([has(await drawerAt("oa", m.unpaid as Bk, NOW), "trips-bk-qr"), has(await drawerAt("oa", ctl.unpaid as Bk, NOW), "trips-bk-qr")], [false, true], "ปุ่ม QR");
    });
    await st("PG-10", "[หน้า+โค้ด] H4: รอบที่มีคนแสดงทางยกเลิกทางเดียว (ไม่มีทั้ง trips-dep-cancel และ trips-dep-cancel-bookings พร้อมกัน · มี trips-dep-cancel-bookings) · ข้อความ departures.* ของกล่องยกเลิก/ตัดสินต่ำกว่าขั้นต่ำไม่มี \"ยังไม่เปิด\" / \"ทำที่นี่ไม่ได้\" / \"not available\"", async () => {
      needFix(); const h = await pageAt("departures", { dep: D("Q") }); const bad: string[] = [];
      if (!has(h, "trips-dep-cancel-bookings") || has(h, "trips-dep-cancel")) bad.push(`ปุ่ม: ใหม่ ${has(h, "trips-dep-cancel-bookings")} เดิม ${has(h, "trips-dep-cancel")}`);
      for (const [k, v] of [...Object.entries(fth), ...Object.entries(fen)]) if (/^departures\.(cancel|decide|dialog)/i.test(k) && /ยังไม่เปิด|ทำที่นี่ไม่ได้|not (yet )?available/i.test(v)) bad.push(`${k}: ${v.slice(0, 50)}`);
      ok(bad.length === 0, bad.slice(0, 5).join(" · "));
    });
  });

  // ═══════════════ PM. สิทธิ์ทุกทาง (บทเรียน T1.7a1) ═══════════════
  await gated("PM", "สิทธิ์ทุกทาง (ใบ §7 · N3)", async () => {
    await st("PM-1", "[บริการ] ตาราง §7 ที่บริการ (ไม่ใช่แค่ action): ยกเลิกรอบมีคน — none · view · st · req · cxl · use ⇒ FORBIDDEN · MANAGER หน่วยอื่น / ร้าน B ⇒ NOT_FOUND · sta · wild · MANAGER ⇒ ได้ · resolve REFUND — req ได้ · cxl/st ⇒ FORBIDDEN · NO_MONEY — cxl ได้ · req/st ⇒ FORBIDDEN", async () => {
      needFix(); const bad: string[] = []; const m1 = await mkMini("PM1"), m2 = await mkMini("PM2"), m3 = await mkMini("PM3");
      for (const t of ["none", "view", "st", "req", "cxl", "use"]) { const r = await cancelSvc(t, m1.dep, { confirm: 2 }); if (!(r.ok === false && r.code === "FORBIDDEN")) bad.push(`ยกเลิก ${t}: ${fmt(r).slice(0, 60)}`); }
      for (const t of ["mgx", "ob"]) { const r = await cancelSvc(t, m1.dep, { confirm: 2 }); if (!(r.ok === false && r.code === "NOT_FOUND")) bad.push(`ยกเลิก ${t}: ${fmt(r).slice(0, 60)}`); }
      for (const [t, dep] of [["sta", m1.dep], ["wild", m2.dep], ["mg", m3.dep]] as const) { const r = await cancelSvc(t, dep, { confirm: 2 }); if (r.ok !== true) bad.push(`ยกเลิก ${t}: ${fmt(r).slice(0, 60)}`); }
      const exp: [string, Bk | undefined, string, boolean][] = [["cxl", m1.paid, "REFUND", false], ["st", m1.paid, "REFUND", false], ["req", m1.paid, "REFUND", true], ["req", m1.unpaid, "NO_MONEY", false], ["st", m1.unpaid, "NO_MONEY", false], ["cxl", m1.unpaid, "NO_MONEY", true]];
      for (const [t, b, c, okWant] of exp) { const r = await resolveSvc(t, b as Bk, c); if (okWant ? r.ok !== true : !(r.ok === false && r.code === "FORBIDDEN")) bad.push(`${c} ${t}: ${fmt(r).slice(0, 60)}`); }
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("PM-2", "[บริการ] ระดับสำเร็จรูปจริง (setStaffLevels): \"ทัวร์: ใช้งาน\" ⇒ ยกเลิกรอบมีคนไม่ได้ (ไม่มี refund.approve) · คืนตาม permissionsForLevel(trips, USE) มี refund.request หรือไม่ · ปิดไม่มีเงินตามมี booking.cancel หรือไม่ · \"ทัวร์: ดู\" ⇒ ไม่ได้ทั้งหมด", async () => {
      needFix(); const lv = LEVELS.mod?.setStaffLevels, pfl = LEVELS.mod?.permissionsForLevel; ok(typeof lv === "function" && typeof pfl === "function", "ไม่มี setStaffLevels/permissionsForLevel");
      const ctxL = { tenantId: tA, actorUserId: U.oa?.userId, membership: { role: "OWNER", unitAccess: ["*"], permissions: {} } };
      for (const [t, l] of [["use", "USE"], ["view", "VIEW"]] as const) { const r = asRec(await (lv as AnyFn)(ctxL, U[t]?.membershipId, { levels: { trips: l } })) ?? {}; ok(r.ok !== false, `setStaffLevels ${t}: ${fmt(r)}`); }
      const use = asRec((pfl as AnyFn)("trips", "USE", {})) ?? {}; const m = await mkMini("PML"); const bad: string[] = [];
      for (const t of ["use", "view"]) { const r = await cancelSvc(t, m.dep, { confirm: 2 }); if (!(r.ok === false && r.code === "FORBIDDEN")) bad.push(`ยกเลิก ${t}: ${fmt(r).slice(0, 60)}`); }
      V(await cancelSvc("oa", m.dep, { confirm: 2 }), "OWNER ยกเลิก");
      const r1 = await resolveSvc("view", m.paid as Bk, "REFUND"), r2 = await resolveSvc("view", m.unpaid as Bk, "NO_MONEY"); if (r1.ok !== false || r2.ok !== false) bad.push("VIEW ทำได้");
      const ru = await resolveSvc("use", m.paid as Bk, "REFUND"); if ((ru.ok === true) !== (use["trips.refund.request"] === true)) bad.push(`USE REFUND ${fmt(ru).slice(0, 60)} (คีย์ ${use["trips.refund.request"]})`);
      const rn = await resolveSvc("use", m.unpaid as Bk, "NO_MONEY"); if ((rn.ok === true) !== (use["trips.booking.cancel"] === true)) bad.push(`USE NO_MONEY ${fmt(rn).slice(0, 60)} (คีย์ ${use["trips.booking.cancel"]})`);
      ok(bad.length === 0, bad.join(" · "));
    });
    // ORACLE-EDIT T1.6 รอบ 3 (มติผู้คุม): MANAGER แจกคีย์ใดก็ได้เพราะ rbac ให้ MANAGER ผ่านทุกคีย์โดยปริยาย (src/lib/core/rbac.ts ~:127 · staff/service.ts:206) — เป็นคุณสมบัติเดิมของแพลตฟอร์ม (ตระกูล OQ55) ไม่ใช่ข้อบกพร่องของ T1.6
    //   ⇒ ข้อนี้ตรึงเฉพาะทางแจกที่ T1.6 มีผล: STAFF ที่ไม่มี trips.refund.approve แจกคีย์นี้ให้ตัวเอง/คนอื่นไม่ได้ · ระดับสำเร็จรูปของ trips (OFF/VIEW/USE) ไม่แถม trips.refund.approve (จึงไม่แถมคู่ status ∧ approve)
    await st("PM-3", "[บริการ] แจกสิทธิ์ (staff/service.ts:206 checkNoEscalation · levels.ts): STAFF ที่มี departure.status แต่ไม่มี trips.refund.approve แจก trips.refund.approve ให้ตัวเอง/คนอื่นไม่ได้ · ตัวควบคุม STAFF ที่มีคีย์ ⇒ แจกได้ (null) · permissionsForLevel(trips, OFF/VIEW/USE) ไม่มี trips.refund.approve (ไม่แถมคู่สิทธิ์ยกเลิกรอบมีคน) — MANAGER แจกได้ทุกคีย์ = คุณสมบัติเดิม (หมายเหตุในโค้ด)", () => {
      const f = STAFFSVC.mod?.checkNoEscalation, pfl = LEVELS.mod?.permissionsForLevel; ok(typeof f === "function" && typeof pfl === "function", `ไม่มี checkNoEscalation/permissionsForLevel (${STAFFSVC.err.slice(0, 60)} ${LEVELS.err.slice(0, 60)})`);
      const stP = { "trips.departure.view": true, "trips.booking.view": true, "trips.departure.status": true }; const ap = { "trips.refund.approve": true };
      const bad: string[] = [];
      if ((f as AnyFn)({ role: "STAFF", unitAccess: [uA], permissions: stP }, stP, { ...stP, ...ap }) === null) bad.push("STAFF แจกให้ตัวเองได้");
      if ((f as AnyFn)({ role: "STAFF", unitAccess: [uA], permissions: stP }, {}, ap) === null) bad.push("STAFF แจกให้คนอื่นได้");
      if ((f as AnyFn)({ role: "STAFF", unitAccess: [uA], permissions: { ...stP, ...ap } }, {}, ap) !== null) bad.push("ตัวควบคุม: STAFF ที่มีคีย์แจกไม่ได้");
      for (const lv of ["OFF", "VIEW", "USE"]) { const m = asRec((pfl as AnyFn)("trips", lv, {})) ?? {}; if (m["trips.refund.approve"] === true) bad.push(`ระดับ ${lv} แถม trips.refund.approve`); }
      ok(bad.length === 0, bad.join(" · "));
    });
  });

  // ── ตรวจว่าไม่มีของค้าง (ก่อน finally ลบ) ──
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { for (const t of tenantIds) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${t}:%`]); } catch (e) { console.log(`  ⚠️ cleanup ถัง: ${errMsg(e)}`); }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try {
    const left = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0]?.n ?? -1;
    const leftU = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]))[0]?.n ?? -1;
    console.log(`  🧹 หลังลบ: ร้านชั่วคราวค้าง ${left} · ผู้ใช้ชั่วคราวค้าง ${leftU}`);
  } catch (e) { console.log(`  ⚠️ ตรวจของค้าง: ${errMsg(e)}`); }
  try { await qcPrisma.$disconnect(); } catch { /* ignore */ }
  await pool.end().catch(() => undefined);
}

console.log(`\nเหลือให้ด่านภาพ + การกดจริง (ผู้คุม · visual-trips t1.6a1): แผงรอบก่อน/หลัง · กล่องยืนยัน (พิมพ์จำนวน) · การ์ดสถานะ · ลิ้นชัก คืน/ปิด · 1440 + 390 · th/en · กดจริง: ยกเลิก 2 แท็บพร้อมกัน · โอนคืนการจ่ายบางส่วน`);
const failed = cks.filter((c) => c.res === "FAIL");
const skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const a1Ck = cks.filter((c) => !c.id.startsWith("MV-")); const mvCk = cks.filter((c) => c.id.startsWith("MV-"));
const broken = failed.filter((c) => !notBuiltIds.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS T1.6a1 + a2 · ร้านยกเลิกรอบที่มีคนจอง · ย้ายรอบ =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} (ยังไม่สร้าง a2 ${notBuiltIds.length} · อื่น ${broken.length}) · ข้าม ${skipped.length}`);
console.log(`a1 (เดิม): ${a1Ck.filter((c) => c.res === "PASS").length}/${a1Ck.length} · a2 (MV): ${mvCk.filter((c) => c.res === "PASS").length}/${mvCk.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt: notBuiltIds, broken, skipped: skipped.map((c) => c.id), a1: `${a1Ck.filter((c) => c.res === "PASS").length}/${a1Ck.length}`, a2: `${mvCk.filter((c) => c.res === "PASS").length}/${mvCk.length}`, groups: groupsOut })}`);
process.exit(exitCode);
