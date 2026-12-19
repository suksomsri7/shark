// QC — TRIPS L1.5 รอบ a1a · เปิดช่องลูกค้าออนไลน์ (PUBLIC+WEB) ให้ขายเหมาเคบิน Liveaboard ผ่านทางตะกร้า + เพดานถือรอชำระ X31 + ปิดทางอื่นทุกบิตเดิม (เต็ม · ตัวนับเตียง · เงิน · ยิงพร้อมกัน · แยกร้าน)
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด · 19 ธ.ค. 2569 · ฐาน wip/trips-l1.5 @1b8245951 + ใบร่าง 2) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.5-current.md (ใบสรุป a1a · ชนะที่ขัด) + L1.5.md ร่าง 2 §2.1–§2.3 §3 §4 · มติผู้คุม (B1–B3 · M1–M8 · OQ278) · สัญญาที่ตรึง = ledger/wo-notes/trips-L1.5a1a-oracle.md
// กลุ่ม: PC ตัวควบคุม (เขียวตั้งแต่รอบ 0) · C ช่องทาง 8 ด่านสองขั้น · L ลิงก์เอเจนซี่ (M5) · K เพดาน X31 (B1) · R ยืนยัน/หมดเวลา/REHOLD (B3) · X ผู้รอล็อกจริง · M เงิน · T แยกร้าน · N ทางเดิมเท่าเดิม (เขียวตั้งแต่รอบ 0) · E ปิดท้าย
// 🔴 ฟิกซ์เจอร์: สินค้า LIVEABOARD ผูกเรือ ตั้ง ACTIVE ตรงฐานของร้านชั่วคราว (ใบ §2.4: ด่านเผยแพร่ถอดใน a1c ⇒ a1a เข้าถึงทางขายด้วยการตั้ง ACTIVE ตรง) · รอบเตียงเกิดเป็นรอบเตียงตั้งแต่ INSERT (mkBerthDep)
//    ผังภาพ 08 (10 เคบิน 20 เตียงหลัก + F1/x เสริม · capacity 21) · ราคาเคบิน D ฿32,900 S ฿27,900 /คน · ค่าอุทยาน ฿1,800/คน เก็บแทน · มัดจำ 30% TRIP_ONLY · ส่วนที่เหลือ 60 วันก่อนเดินทาง (ภาพ 03: 69,400 / 19,740 / 49,660)
// 🔴 ข้อคงที่ I-1…I-6 ด้วย binv() ตัวเดียว (ร่วมกับ l1.4a1a…a3) ท้ายทุกกลุ่มที่แตะรอบเตียง
// 🔴 "ยังไม่สร้าง" (NOTBUILT): ข้อ st2 ทั้งหมดจนกว่า liveaboard/berths.ts ส่งออก berthChannelOpen ที่รับ 3 อาร์กิวเมนต์ (SN-1) · ข้อ st2 ที่ผลบนฐานตรงอยู่แล้วก็ยังเป็น NOTBUILT (PREPASS)
//    ฟิกซ์เจอร์ล้ม = FAIL เสมอ (FixFail) ⇒ รอบ 0 ที่ไม่มี FAIL = harness/ฟิกซ์เจอร์วิ่งจริงบนฐาน · PC + N + ข้อ st (ทางปิดที่ต้องคงเดิม) ต้องเขียวตั้งแต่รอบ 0
// 🔴 ไม่แตะ seed ร่วม · ร้าน/เรือชั่วคราว slug `trips-l15a1a-*` ลบใน finally + กวาดค้างตอนเริ่ม (Vessel* ผ่าน GUC shark.ledger_purge) · ไม่ยิงเครือข่ายออก
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.5a1a.mts
//
// ═══════════════ สัญญาที่ข้อสอบอ่าน (SN-n) ═══════════════
// SN-1 liveaboard/berths.ts: berthChannelOpen(actorKind, channel, mode: "WHOLE"|"BERTH") — 3 พารามิเตอร์ ไม่มีค่าเริ่ม (Function.length = 3 = ตัวบอก "สร้างแล้ว")
//      STAFF+COUNTER ⇒ true ทุก mode · PUBLIC+WEB ⇒ true เฉพาะ WHOLE · อื่นทั้งหมด ⇒ false
// SN-2 ทางตะกร้าของ PUBLIC+WEB (quoteTrips · holdTrips · confirmTrips) รับบรรทัดเหมาเคบิน { wholeCabinIds, pax } บนสินค้า ACTIVE ⇒ ผลรูปเดียวกับทางทัวร์ PUBLIC (W1.2):
//      quote value.totals.payable.satang · paymentSchedule/dues · hold value {basketId, holdIds, expiresAt} · confirm value [{bookingId, status "HOLD", publicToken}]
//      hold: TripHold purpose PAYMENT · unitIds = เตียงหลักทุกเตียงของเคบินที่เลือก · idempotencyKey ขึ้นต้น "pub:" · เตียง HELD · ยืนยัน: เตียง SOLD ผูกบรรทัด SEAT
// SN-3 ปิด (SLOT_CLOSED details.reason "BERTH_CHANNEL_CLOSED"): PUBLIC บรรทัด BERTH (unitIds เตียงหลัก) · PUBLIC WHOLE + เตียงเสริม (unitIds) · + extraBerthPaxTypeId · + berthSex · + confirmShare
//      · PUBLIC ช่อง LIFF/EMBED · STAFF ช่อง POS · AGENT · PUBLIC placeHold ตรงด้วย unitIds — ไม่มีการเขียน · ขั้น 1 (ผู้กระทำ/ช่องที่ไม่ใช่สองคู่) ไม่มีคำสั่งแตะ "TripUnit"/"VesselCabin"/"VesselBerth"
// SN-4 PUBLIC + quote.attribution.linkId + บรรทัดเตียง ⇒ VALIDATION details.reason "BERTH_LINK_NOT_READY" (quote และ hold) · ไม่มีการเขียน · staffCode อย่างเดียวผ่านได้
// SN-5 เพดาน X31 (trips.public.unpaidHoldMaxPct ค่าเริ่ม 50 · เพดาน = ceil((capacity − reserved) × % / 100)) บนทางตะกร้าบรรทัดเตียงของ PUBLIC: นับ hold ACTIVE "pub:" PAYMENT|SHOP_CONFIRM ของรอบ +
//      prior (เตียงของบรรทัดก่อนหน้าบนรอบเดียวกันในตะกร้านี้) + qty · ยังไม่มีแถวที่นับ ⇒ ผ่าน · เกิน ⇒ HOLD_LIMIT details.reason "PUBLIC_UNPAID_SHARE" + retryAfterSec (1…holdMinutes×60) · ไม่มีการเขียน · STAFF ไม่นับ
// SN-6 PUBLIC confirm + onExpired "REHOLD" ⇒ VALIDATION details.fields ["onExpired"] · หมดเวลา ⇒ HOLD_EXPIRED · เตียงกลับ FREE โดยตัวกวาด · ไม่มีการจอง
// SN-7 BERTH_TAKEN ของ PUBLIC ไม่มี details.status / details.unitIds
// SN-8 ทางที่ใช้ (มีอยู่แล้ว): placeHold · holdTrips · confirmTrips · bookTripsNow · quoteTrips · runExpireHolds · runPaymentDue · recordTripPayment · acceptLatePayment · executeTripRefund · listTripDues
//
// ═══════════════ OC-n (ใบไม่ชัด · ผู้เขียนข้อสอบเลือกทางที่ปลอดภัยกว่า) ═══════════════
// OC-1 M4 "ตรวจที่บริการ" ไม่ระบุรหัส ⇒ ตรึง SLOT_CLOSED BERTH_CHANNEL_CLOSED (ใบ §2.1 ขั้น 2) ทั้ง quote และ hold
// OC-2 M5 ไม่ระบุรหัส ⇒ ตรึง VALIDATION reason BERTH_LINK_NOT_READY (ใบ §2.1) · ลิงก์ในข้อสอบเป็น id ที่ไม่มีจริง — ต้องปฏิเสธก่อนอ่านลิงก์ (ไม่ใช่ NOT_FOUND)
// OC-3 "จำนวน SQL เท่าเดิม" = ค่าที่วัดบนฐาน @1b8245951 หลังอุ่นหนึ่งครั้ง (PINS · ไม่นับ BEGIN/COMMIT/SET/SAVEPOINT) · ผล = ผลทั้งก้อนเท่าค่าที่วัดบนฐาน (รหัส + reason)
// OC-4 M7 ยืนยัน ∥ ตัวกวาด: ไม่ตรึงผู้ชนะ · ตรึงผลอย่างใดอย่างหนึ่ง (ok + เตียง SOLD | HOLD_EXPIRED + เตียง FREE) · ข้อคงที่ · ไม่มี THROW/ข้อผิดดิบ · 40P01 ที่ลองใหม่สำเร็จไม่นับเป็นผิด
// OC-5 AUTO_RELEASE (ใบ §3 · ไล่โค้ดแล้ว): ตรึง "ยื่นคำขอคืน · เตียงยัง SOLD" แล้ว "บันทึกโอนคืน ⇒ เตียง FREE" — ไม่ตรึงยอดคืน (ตามตาราง T20 ของ snapshot)
// OC-6 รับเงินช้าหลายห้อง (ใบ §3): ตรึงผล REFUND reason SOLD_OUT ไม่ฟื้นบางส่วน · เคบินที่ยังว่างคง FREE
// OC-7 K-8 ยิงพร้อมกันหลายเครื่อง: ตรึงเพดาน held ≤ 11 + มี HOLD_LIMIT ≥ 1 + held = 2 × จำนวนที่สำเร็จ (ไม่ตรึงจำนวนสำเร็จที่แน่นอน)
// OC-8 ทางทัวร์ PUBLIC (N) วัดบนสินค้า TOUR ของร้านชั่วคราว (ไม่ใช่ seed ของ W1.2)
// OC-9 confirm ของ PUBLIC ใช้ pay PAY_NOW + booker ชื่อ/เบอร์ (รูปเดียวกับ platform/trips-book.ts:1012)
//
// ═══════════════ ตัวกลายพันธุ์ที่ตั้งใจจับ (≥ 10) ═══════════════
// MU-1  berthChannelOpen คืน true ให้ PUBLIC ทุก mode (ลืมตรวจ WHOLE) ⇒ C-6 C-7
// MU-2  เปิด PUBLIC ทุกช่อง (ลืมตรวจ WEB) ⇒ C-10 C-11 (LIFF/EMBED)
// MU-3  ตัดสิน mode จาก share.mode ของคำขอแทนตัวแก้เตียง/รูปบรรทัด (M3) ⇒ C-6
// MU-4  ไม่ตรวจเตียงเสริม/extraBerthPaxTypeId/berthSex ของ PUBLIC (M4) ⇒ C-8 C-9 C-9b
// MU-5  ขั้น 1 ย้ายไปหลังตัวแก้เตียง (AGENT/POS แตะ TripUnit/VesselCabin) ⇒ C-12 N-4 N-5
// MU-6  ไม่ปฏิเสธ linkId บนบรรทัดเตียง (M5) ⇒ L-1 L-2
// MU-7  ทางตะกร้าบรรทัดเตียงข้าม assertPublicShareInTx (B1 · publicShare=false เดิม) ⇒ K-1 K-8
// MU-8  prior = 0 (ไม่นับบรรทัดก่อนหน้าในตะกร้า) ⇒ K-4
// MU-9  นับ hold ของ STAFF เข้าเพดาน ⇒ K-3
// MU-10 BERTH_TAKEN ของ PUBLIC บอกสถานะ/unitIds (isPublic → publicRule ผิดทาง) ⇒ C-5
// MU-11 placeBerthHoldTx เปิด PUBLIC ตาม (placeHold ตรงด้วย unitIds) ⇒ C-13
// MU-12 REHOLD เปิดให้ PUBLIC ⇒ R-1 R-2
// MU-13 เพดานนับ hold ที่หมดเวลาแล้ว ⇒ K-6
// MU-14 ข้ามด่านแยกร้านของ wholeCabinIds (ใช้ id ข้ามร้าน) ⇒ T-1
//
// ═══════════════ harness · ฟิกซ์เจอร์ (จาก qc-trips-l1.4a3.mts · เปลี่ยนชื่อชุด/ร้าน · balanceDueDaysBefore 60 ตามภาพ 03) ═══════════════
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-l1.5a1a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ ตัวนับ SQL จริง (ก่อน import @/lib/core/db · แบบ qc-trips-l1.3a1) ═══════════════
let logging = false; const sqlLog: string[] = [];
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (logging && !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(ev.query)) sqlLog.push(ev.query); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 400); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const num = (v: unknown) => Number(v ?? NaN);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `l15a1${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l15a1a-";
const EMAIL_PREFIX = "trips-l15a1a-";
const IDN_MARK = "QC-L15A1A";

const pgCode = (e: unknown): string => (asRec(e) && "code" in (e as Rec) ? String((e as Rec).code) : "");
const sorted = (xs: string[]) => [...xs].sort();
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${errMsg(e)}`); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${errMsg(e)}`); });
let BUILT = false;
/** ฟิกซ์เจอร์ล้ม (ก่อนถึงสิ่งที่ข้อตรวจ) = FAIL เสมอ แม้ยังไม่สร้าง — รอบ 0 ต้องไม่มีข้อนี้ (ตัวพิสูจน์ว่า harness/ฟิกซ์เจอร์วิ่งจริงบนฐาน) */
class FixFail extends Error {}
const fixt = async <T,>(what: string, f: () => Promise<T>): Promise<T> => { try { return await f(); } catch (e) { if (e instanceof FixFail) throw e; throw new FixFail(`ฟิกซ์เจอร์ ${what}: ${errMsg(e)}`); } };
const PREPASS: string[] = [];
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, a: boolean) => {
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    // ข้อ st2 ที่ผลบนฐานตรงอยู่แล้ว (เช่น NOT_SELLABLE ของ a1a) ยังนับผ่านไม่ได้จนมีโค้ด a3 — กันข้อเขียวเพราะยังไม่มีอะไรเปลี่ยน
    if (a && !BUILT) { PREPASS.push(id); record(id, name, "NOTBUILT", "ผลบนฐานตรงกับที่คาดแล้ว — นับเมื่อมีโค้ด a1a (berthChannelOpen 3 อาร์กิวเมนต์)"); return; }
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof NotBuilt || e instanceof FixFail ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof FixFail ? "FAIL" : e instanceof NotBuilt || (a && !BUILT) ? "NOTBUILT" : "FAIL", why);
  }
};
const st = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, false);
const st2 = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, true);
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const withTimeout = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: เกิน ${ms / 1000} วิ (ค้าง?)`)), ms); })]); } finally { if (t) clearTimeout(t); }
};

// ═══════════════ กับดักเครือข่าย ═══════════════
const NET: string[] = [];
const ALLOW = new Set<string>(["localhost", "127.0.0.1", "::1"]);
for (const k of ["DATABASE_URL", "DIRECT_URL"]) { try { const h = new URL(String(process.env[k] ?? "")).hostname.toLowerCase(); if (h) ALLOW.add(h); } catch { /* */ } }
{
  const G = globalThis as unknown as Rec;
  G.fetch = async (input: unknown) => { NET.push(`fetch:${String(asRec(input)?.url ?? input).slice(0, 80)}`); throw new Error("qc-trap: fetch ถูกบล็อก"); };
  const D = dnsDefault as unknown as Rec;
  const origLookup = D.lookup as AnyFn;
  D.lookup = function (this: unknown, host: unknown, ...rest: unknown[]) {
    if (typeof host === "string" && ALLOW.has(host.toLowerCase())) return origLookup.call(this, host, ...rest);
    NET.push(`dns.lookup:${String(host)}`);
    const cb = rest[rest.length - 1];
    if (typeof cb === "function") process.nextTick(() => (cb as AnyFn)(Object.assign(new Error("qc-trap ENOTFOUND"), { code: "ENOTFOUND" })));
    return undefined;
  };
}

// ═══════════════ สเปก ═══════════════
const DEL_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"] as const;
const NOW = new Date("2027-04-01T03:00:00.000Z"); // 10:00 BKK · รอบทั้งหมดอยู่ พ.ค. 2027
const MIN = 60_000, HOUR = 3_600_000;
const at = (ms: number) => new Date(NOW.getTime() + ms);
const EFF2 = "2027-05-01";
const ADULT_PRICE = 100_000;
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const sk = (d: number, c: number, b: number) => `${pad(d, 3)}|${pad(c, 4)}|${pad(b, 2)}`;
type BS = [string, string, boolean?];
type CabinSpec = { code: string; deck: number; type: string; bedType: string; sell: boolean; berths: BS[] };
const BUNK: BS[] = [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER"]];
const TWN: BS[] = [["1", "SINGLE"], ["2", "SINGLE"]];
const cD = (code: string, berths: BS[] = TWN): CabinSpec => ({ code, deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths });
const cS = (code: string): CabinSpec => ({ code, deck: 2, type: "S", bedType: "BUNK", sell: true, berths: BUNK });
/** ผังภาพ 08: 10 เคบิน 20 เตียงหลัก (D1–D4 + F1 ขายเหมา · S1–S5 sellPerBerth=true) + เตียงเสริม F1/x (EXTRA ขายได้) = 21 แถว · capacity 21 */
const SPEC08: CabinSpec[] = [cD("D1"), cD("D2"), cD("D3"), cD("D4"), cS("S1"), cS("S2"), cS("S3"), cS("S4"), cS("S5"), cD("F1", [["1", "SINGLE"], ["2", "SINGLE"], ["x", "EXTRA"]])];
const ACTIVE_BK = ["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID"];

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
type Qy = pg.Pool | pg.ClientBase;
const q = async <X extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<X>(sql, params)).rows;
const n1 = async (sql: string, params: unknown[] = []): Promise<number> => Number((await q<{ n: number }>(sql, params))[0]?.n ?? -1);
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => {
  if (!colCache.has(table) || (colCache.get(table) ?? []).length === 0) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const tableExists = async (t: string) => (await q<{ r: string | null }>(`SELECT to_regclass($1)::text AS r`, [`"${t}"`]))[0]?.r != null;
const conDef = async (table: string, name: string): Promise<string | null> => (await q<{ def: string }>(
  `SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0]?.def ?? null;
const literalsOf = (def: string) => [...def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]);
async function insertRow(c: Qy, table: string, row: Rec): Promise<string> {
  const cs = await cols(table);
  if (cs.length === 0) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...row };
  for (const col of cs) {
    if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue;
    const t = col.data_type;
    if (col.column_name === "id") { v.id = rid("id"); continue; }
    if (t === "text" || t.startsWith("character")) { const d = await conDef(table, `${table}_${col.column_name}_check`); v[col.column_name] = (d && literalsOf(d)[0]) || `qc${hex(3)}`; continue; }
    v[col.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}"
      : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const ty = new Map(cs.map((x) => [x.column_name, x.data_type] as [string, string]));
  const keys = Object.keys(v);
  await c.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; const t = ty.get(k); if ((t === "jsonb" || t === "json") && x !== null && typeof x !== "string") return JSON.stringify(x); return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";
const pubSql = (versionId: string, eff: string) => `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '${eff}',
  "berthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}'), "sellableBerthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}' AND b.sellable) WHERE id = '${versionId}'`;
// ── สองการเชื่อมต่อจริง (แบบ l1.3a1/k1.1): ตัวขวางถือล็อก 1a · ยืนยันผู้รอจริงด้วย pg_stat_activity.wait_event_type='Lock' + pg_blocking_pids ก่อนปล่อย (ไม่พึ่งเวลา) ──
const newClient = async (): Promise<pg.Client> => { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); await c.query("SET lock_timeout = '25s'"); await c.query("SET statement_timeout = '60s'"); return c; };
const pidOf = async (c: pg.ClientBase) => Number((await c.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
/** ผู้รอล็อกทั้งสาย (ปิดทรานซิทีฟ) ของตัวขวาง */
const waitersOf = async (pid: number) => n1(`WITH RECURSIVE w(p) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.p = ANY(pg_blocking_pids(a.pid)) WHERE a.wait_event_type = 'Lock') SELECT (count(*) - 1)::int AS n FROM w`, [pid]);
const waitBlocked = async (pid: number, want = 1, ms = 30_000): Promise<number> => { let b = 0; const t0 = Date.now(); while (Date.now() - t0 < ms && b < want) { await sleep(50); b = await waitersOf(pid); } return b; };
const blocker = async (sql: string, params: unknown[]) => { const c = await newClient(); await c.query("BEGIN"); await c.query(sql, params); return c; };
const lockDep = (depId: string) => blocker(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [depId]);
/** ตัวขวางต้องมีผู้รอจริง ≥ n — ไม่งั้นข้อ X เขียวเพราะคำสั่งวิ่งเรียงกันเฉย ๆ */
const mustWait = async (c: pg.Client, n: number) => { const w = await waitBlocked(await pidOf(c), n); if (w < n) throw new AssertFail(`ตัวขวางมีผู้รอ ${w} < ${n} (คำสั่งไม่ได้รอล็อกจริง)`); };
const release = async (c: pg.Client) => { await c.query("COMMIT").catch(() => undefined); await c.end().catch(() => undefined); };

// ═══════════════ ล้าง ═══════════════
const tenantIds: string[] = [];
async function cleanupPlans(tids: string[]): Promise<string> {
  if (!tids.length || !(await tableExists("Vessel"))) return "";
  const c = await pool.connect();
  try {
    await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '20s'"); await c.query(GUC_ON);
    for (const t of DEL_ORDER) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]);
    await c.query("COMMIT"); return "GUC";
  } catch (e) { await c.query("ROLLBACK").catch(() => undefined); return `FAILED ${errMsg(e).slice(0, 80)}`; } finally { c.release(); }
}
let tenantTables: string[] | null = null;
async function cleanupTenants(tids: string[]): Promise<void> {
  if (!tids.length) return;
  const how = await cleanupPlans(tids);
  if (how && how !== "GUC") console.log(`  ⚠️ ล้างผัง: ${how}`);
  if (!tenantTables) tenantTables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  let pending = [...tenantTables];
  for (let pass = 0; pass < 14 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) {
      const c = await pool.connect();
      try { await c.query("BEGIN"); await c.query(GUC_ON); await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); await c.query("COMMIT"); }
      catch { await c.query("ROLLBACK").catch(() => undefined); next.push(t); } finally { c.release(); }
    }
    pending = next;
  }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupGlobal(): Promise<void> {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
  try { await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}

// ═══════════════ main ═══════════════
let exitCode = 1;
const appMods: Rec[] = [];
const DEAD: string[] = [];
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupGlobal();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const DBOK = (await tableExists("Vessel")) && (await tableExists("TripUnit"));
  const TRI = await tryImport("@/lib/modules/trips"), CAPI = await tryImport("@/lib/modules/trips/capacity");
  const DPLI = await tryImport("@/lib/modules/trips/liveaboard/deckplan"), DCOREI = await tryImport("@/lib/modules/trips/liveaboard/deckplan-core");
  const DBI = await tryImport("@/lib/core/db"), SETI = await tryImport("@/lib/core/settings");
  if (DBI.mod) appMods.push(DBI.mod);
  const TR = TRI.mod, CAP = CAPI.mod, DPL = DPLI.mod, DCORE = DCOREI.mod;
  const BERI = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berths.ts")) ? await tryImport("@/lib/modules/trips/liveaboard/berths") : { mod: null, err: "ไม่มี liveaboard/berths.ts" };
  const PCI = await tryImport("@/lib/modules/trips/pricing-core"), PRI = await tryImport("@/lib/modules/trips/pricing"), BCI = await tryImport("@/lib/modules/trips/booking-core"), PUBI = await tryImport("@/lib/modules/trips/public-booking");
  const BER = BERI.mod, PCORE = PCI.mod, PRC = PRI.mod, PUBB = PUBI.mod;
  const holdReqShape = R(R(BCI.mod?.holdRequestSchema).shape);
  const VESI = await tryImport("@/lib/modules/trips/liveaboard/vessel"), BMI = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berth-map.ts")) ? await tryImport("@/lib/modules/trips/liveaboard/berth-map") : { mod: null, err: "" };
  const VES2 = VESI.mod, BMAP = BMI.mod;
  // a1a "สร้างแล้ว" = berths.berthChannelOpen รับ 3 อาร์กิวเมนต์ (SN-1) — ก่อนนั้นข้อ st2 = ยังไม่สร้าง
  BUILT = typeof BER?.berthChannelOpen === "function" && (BER.berthChannelOpen as AnyFn).length === 3;
  console.log(`  ℹ️ สถานะ a1a: berthChannelOpen ${typeof BER?.berthChannelOpen === "function" ? `${(BER?.berthChannelOpen as AnyFn).length} อาร์กิวเมนต์` : "ไม่มี"} ⇒ ${BUILT ? "สร้างแล้ว" : "ยังไม่สร้าง"} · ตาราง ${DBOK ? "มี" : "ไม่มี"}`);
  const needDb = () => { if (!DBOK) throw new AssertFail("ไม่มีตาราง Vessel/TripUnit"); };

  type Ctx = { tenantId: string; actorUserId: string };
  const ALL: [string, Rec][] = [];
  const trf = (name: string): AnyFn => { const f = TR?.[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name} (${TRI.err.slice(0, 80)})`); return f as AnyFn; };
  /** เรียกแบบทน throw (ทางขาย · ตัดสินเอง) */
  const tsoft = async (name: string, ...a: unknown[]): Promise<Rec> => { let r: Rec; try { r = asRec(await trf(name)(...a)) ?? { ok: "NONE" }; } catch (e) { r = { ok: "THROW", e: errMsg(e), code: pgCode(e) }; } ALL.push([name, r]); return r; };
  const fsoft = async (f: unknown, name: string, ...a: unknown[]): Promise<Rec> => { if (typeof f !== "function") throw new AssertFail(`ไม่มี ${name}`); let r: Rec; try { r = asRec(await (f as AnyFn)(...a)) ?? { ok: "NONE" }; } catch (e) { r = { ok: "THROW", e: errMsg(e), code: pgCode(e) }; } ALL.push([name, r]); return r; };
  const okR = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };
  const V = (r: Rec, what: string): Rec => R(okR(r, what).value);
  const reasonOf = (r: Rec) => String(R(r.details).reason ?? r.reason ?? "");
  const failR = (r: Rec, code: string | readonly string[], what: string, reason?: string): Rec => {
    const cs: readonly string[] = typeof code === "string" ? [code] : code;
    if (r.ok !== false || !cs.includes(String(r.code)) || (reason !== undefined && reasonOf(r) !== reason)) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${cs.join("|")}${reason ? ` reason ${reason}` : ""}`);
    return r;
  };
  const berthClosed = (r: Rec, what: string) => failR(r, "SLOT_CLOSED", what, "BERTH_MODE");
  const noDead = (r: Rec, what: string) => { if (/40P01|deadlock/i.test(JSON.stringify(r))) { DEAD.push(what); throw new AssertFail(`${what}: 40P01 ${fmt(r)}`); } };
  const nowD = () => new Date();

  // ── ร้าน/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB");
  let setupErr = "";
  const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.5a1a ${tag}`, updatedAt: nowD() });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: nowD(), updatedAt: nowD() });
    U[tag] = uid;
  };
  const setS = async (t: string, who: string, changes: Rec[]) => {
    const f = SETI.mod?.setSettings; if (typeof f !== "function") throw new Error(`settings ไม่มี setSettings (${SETI.err.slice(0, 60)})`);
    const r = R(await (f as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who] }, { tenantId: t }, changes, { ackLegalWarn: true }));
    if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`);
  };
  const unitSet = (u: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: u, value });
  const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  const baseSettings = (u: string): Rec[] => [
    unitSet(u, "trips.sell.departureHorizonDays", 365), unitSet(u, "trips.tax.vatRegistered", VATREG), unitSet(u, "trips.pay.depositPct", 30), unitSet(u, "trips.pay.depositBase", "TRIP_ONLY"),
    unitSet(u, "trips.pay.balanceDueDaysBefore", 60), unitSet(u, "trips.pay.overdueAction", "AUTO_RELEASE"), unitSet(u, "trips.pay.overdueGraceHours", 0), unitSet(u, "trips.sell.holdMinutes", 15),
    unitSet(u, "trips.cancel.autoApproveUpTo", 100_000_000), unitSet(u, "trips.cancel.shopCancelRefund", { EXTERNAL: 50, MIN_NOT_MET: 100, SHOP_FAULT: 100 }), unitSet(u, "trips.cancel.moveFreeWithinDays", 60),
  ];
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.5a1a ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: nowD() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uB, tB, "b"]] as const)
      await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: nowD() });
    await mkUser("oa", tA, "OWNER", ["*"], {});
    await mkUser("ob", tB, "OWNER", ["*"], {});
    await setS(tA, "oa", baseSettings(uA));
    await setS(tB, "ob", baseSettings(uB));
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { needDb(); if (setupErr) throw new AssertFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa");

  // ═══════════════ ฟิกซ์เจอร์: เรือ · ผัง (แบบ l1.3a1) ═══════════════
  type P = { versionId: string };
  type Ves = { t: string; u: string; vessel: string; v1: P; v2: P | null; types: Record<string, string> };
  type Mut = { op: "add"; cabin: string; code: string; kind: string; sellable?: boolean } | { op: "addCabin"; code: string; berths: BS[] } | { op: "rm"; path: string } | { op: "type"; cabin: string; type: string };
  const rowsOf = async (versionId: string): Promise<Rec> => ({
    decks: await q(`SELECT id, name, "sortOrder", canvas, areas, "backgroundFileId" FROM "VesselDeck" WHERE "versionId" = $1 ORDER BY "sortOrder", id`, [versionId]),
    cabins: await q(`SELECT id, "deckId", "cabinKey", code, "cabinTypeId", "bedType", "sellPerBerth", "sortOrder", layout FROM "VesselCabin" WHERE "versionId" = $1 ORDER BY "deckId", "sortOrder", id`, [versionId]),
    berths: await q(`SELECT id, "cabinId", "berthKey", code, "sortOrder", "sortKey", "bedKind", sellable FROM "VesselBerth" WHERE "versionId" = $1 ORDER BY "sortKey", id`, [versionId]),
  });
  async function mkPlanRows(c: Qy, t: string, u: string, vesselId: string, versionId: string, specs: CabinSpec[], types: Record<string, string>): Promise<void> {
    const deckIds = new Map<number, string>();
    for (const d of [...new Set(specs.map((s) => s.deck))].sort((a, b) => a - b)) { const id = rid("dk"); await insertRow(c, "VesselDeck", { id, tenantId: t, unitId: u, versionId, name: { th: `ดาดฟ้า ${d}`, en: `Deck ${d}` }, sortOrder: d, canvas: { mode: "GRID", cols: 12, rows: 4 }, areas: [], updatedAt: nowD() }); deckIds.set(d, id); }
    const perDeck = new Map<number, number>();
    for (const s of specs) {
      const ck = rid("ck");
      await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: t, unitId: u, vesselId, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
      const cs = perDeck.get(s.deck) ?? 0; perDeck.set(s.deck, cs + 1);
      const cid = rid("cb");
      await insertRow(c, "VesselCabin", { id: cid, tenantId: t, unitId: u, versionId, vesselId, deckId: deckIds.get(s.deck) ?? "", cabinKey: ck, code: s.code, cabinTypeId: types[s.type] ?? "", bedType: s.bedType, sellPerBerth: s.sell, layout: { x: cs * 2, y: s.deck, w: 2, h: 1 }, sortOrder: cs, updatedAt: nowD() });
      for (const [i, [bc, kind, sell]] of s.berths.entries()) await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: t, unitId: u, versionId, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: sk(s.deck, cs, i), bedKind: kind, sellable: sell !== false, updatedAt: nowD() });
    }
  }
  async function copyPlan(c: Qy, from: string, to: string, suf: string): Promise<void> {
    const remap: Record<string, Record<string, string>> = { VesselDeck: { id: `x.id || '${suf}'`, versionId: `'${to}'` }, VesselCabin: { id: `x.id || '${suf}'`, versionId: `'${to}'`, deckId: `x."deckId" || '${suf}'` }, VesselBerth: { id: `x.id || '${suf}'`, versionId: `'${to}'`, cabinId: `x."cabinId" || '${suf}'` } };
    for (const t of ["VesselDeck", "VesselCabin", "VesselBerth"]) { const cl = (await cols(t)).map((x) => x.column_name); const m = remap[t] ?? {}; await c.query(`INSERT INTO "${t}" (${cl.map((k) => `"${k}"`).join(", ")}) SELECT ${cl.map((k) => m[k] ?? `x."${k}"`).join(", ")} FROM "${t}" x WHERE x."versionId" = $1`, [from]); }
  }
  async function applyMut(c: Qy, v: { t: string; u: string; types?: Record<string, string> }, versionId: string, m: Mut): Promise<void> {
    const cab = async (code: string) => (await c.query(`SELECT c.id, c."sortOrder" so, d."sortOrder" dso FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c.code = $2`, [versionId, code])).rows[0] as Rec | undefined;
    if (m.op === "type") { const cb = await cab(m.cabin); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${m.cabin}`); await c.query(`UPDATE "VesselCabin" SET "cabinTypeId" = $2 WHERE id = $1`, [cb.id, v.types?.[m.type] ?? ""]); return; }
    if (m.op === "rm") { const [cc, bc] = m.path.split("/"); const cb = await cab(cc ?? ""); await c.query(`DELETE FROM "VesselBerth" WHERE "cabinId" = $1 AND code = $2`, [cb?.id, bc]); return; }
    if (m.op === "add") {
      const cb = await cab(m.cabin); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${m.cabin}`);
      const n = Number((await c.query(`SELECT coalesce(max("sortOrder"), -1) + 1 AS n FROM "VesselBerth" WHERE "cabinId" = $1`, [cb.id])).rows[0]?.n ?? 0);
      await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: v.t, unitId: v.u, versionId, cabinId: cb.id, berthKey: rid("bk"), code: m.code, sortOrder: n, sortKey: sk(Number(cb.dso), Number(cb.so), n), bedKind: m.kind, sellable: m.sellable !== false, updatedAt: nowD() });
      return;
    }
    const any = (await c.query(`SELECT c."deckId", c."vesselId", c."cabinTypeId", d."sortOrder" dso FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c."bedType" = 'BUNK' LIMIT 1`, [versionId])).rows[0] as Rec;
    const so = Number((await c.query(`SELECT coalesce(max("sortOrder"), -1) + 1 AS n FROM "VesselCabin" WHERE "deckId" = $1`, [any.deckId])).rows[0]?.n ?? 0);
    const ck = rid("ck"), cid = rid("cb");
    await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: v.t, unitId: v.u, vesselId: any.vesselId, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
    await insertRow(c, "VesselCabin", { id: cid, tenantId: v.t, unitId: v.u, versionId, vesselId: any.vesselId, deckId: any.deckId, cabinKey: ck, code: m.code, cabinTypeId: any.cabinTypeId, bedType: "BUNK", sellPerBerth: true, layout: { x: so * 2, y: 2, w: 2, h: 1 }, sortOrder: so, updatedAt: nowD() });
    for (const [i, [bc, kind, sell]] of m.berths.entries()) await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: v.t, unitId: v.u, versionId, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: sk(Number(any.dso), so, i), bedKind: kind, sellable: sell !== false, updatedAt: nowD() });
  }
  /** เรือชั่วคราว · v1 PUBLISHED 1 ม.ค. · v2 = สำเนา v1 + muts (ร่าง หรือ PUBLISHED eff2 ถ้า pub2) */
  async function mkVes(code: string, o: { t?: string; u?: string; spec?: CabinSpec[]; muts?: Mut[]; pub2?: boolean } = {}): Promise<Ves> {
    const t = o.t ?? tA, u = o.u ?? uA;
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const vessel = rid("ves");
      await insertRow(c, "Vessel", { id: vessel, tenantId: t, unitId: u, code: `${code}${hex(2).toUpperCase()}`.slice(0, 12), name: { th: `เรือทดสอบ ${code}`, en: `QC ${code}` }, status: "ACTIVE", maxGuests: 40, photoFileIds: [], resourceId: null, updatedAt: nowD() });
      const types: Record<string, string> = {};
      for (const k of ["S", "D", "E"]) { const id = rid("typ"); await insertRow(c, "VesselCabinType", { id, tenantId: t, unitId: u, vesselId: vessel, code: k, name: { th: k, en: k }, basePriceMinor: 100_000, currency: "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: nowD() }); types[k] = id; }
      const v1 = rid("ver");
      await insertRow(c, "VesselDeckPlanVersion", { id: v1, tenantId: t, unitId: u, vesselId: vessel, version: 1, status: "DRAFT", updatedAt: nowD() });
      await mkPlanRows(c, t, u, vessel, v1, o.spec ?? SPEC08, types);
      await c.query(pubSql(v1, "2027-01-01"));
      let v2: string | null = null;
      if (o.muts) {
        v2 = rid("ver");
        await insertRow(c, "VesselDeckPlanVersion", { id: v2, tenantId: t, unitId: u, vesselId: vessel, version: 2, status: "DRAFT", basedOnVersionId: v1, effectiveFrom: EFF2, updatedAt: nowD() });
        await copyPlan(c, v1, v2, `v2${hex(2)}`);
        for (const m of o.muts) await applyMut(c, { t, u, types }, v2, m);
        if (o.pub2) await c.query(pubSql(v2, EFF2));
      }
      await c.query("COMMIT");
      return { t, u, vessel, v1: { versionId: v1 }, v2: v2 ? { versionId: v2 } : null, types };
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  }
  const v2of = (v: Ves): string => { if (!v.v2) throw new AssertFail("ฟิกซ์เจอร์ไม่มี v2"); return v.v2.versionId; };
  type Prod = { id: string; opt: string; t: string; u: string; adult: string; child: string; infant: string; park: string };
  /** สินค้า LIVEABOARD (DRAFT · ผูกเรือ) + ตัวเลือก 3 คืน · ประเภทคน ADULT CHILD (นับที่) INFANT (ไม่นับ) · ราคากลาง ADULT ฿1,000 (บรรทัดทัวร์)
   *  ราคาเคบิน (L1.3 · paxTypeId null): S ฿27,900 · D ฿32,900 · E ไม่มีแถว (PRICE_MISSING) · INFANT ฿0 ทุกเคบิน · ค่าอุทยาน PER_PAX ฿1,800 เก็บแทน */
  const CABIN_PRICE: Record<string, number> = { S: 2_790_000, D: 3_290_000 };
  const mkProd = async (v: Ves | null, o: { status?: string } = {}): Promise<Prod> => {
    const t = v?.t ?? tA, u = v?.u ?? uA, id = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt"), infant = rid("pt"), park = rid("xp");
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug: `l14b-${hex(5)}`, productType: "LIVEABOARD", sourceKind: "OWN", status: o.status ?? "DRAFT", title: JSON.stringify({ th: "ทริปเรือทดสอบ L1.4b", en: "QC L1.4b" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: v?.vessel ?? null, updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: 3, sortOrder: 1, active: true, updatedAt: nowD() });
    for (const [pid, code, cc, so] of [[adult, "ADULT", true, 0], [child, "CHILD", true, 1], [infant, "INFANT", false, 2]] as const)
      await insertRow(pool, "TripPaxType", { id: pid, tenantId: t, unitId: u, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: cc, active: true, sortOrder: so, updatedAt: nowD() });
    const price = (paxTypeId: string | null, cabinTypeId: string | null, amountMinor: number) => insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId, cabinTypeId, seasonId: null, departureId: null, currency: "THB", amountMinor, weekdayMask: null, priority: 0, updatedAt: nowD() });
    await price(adult, null, 100_000); await price(child, null, 80_000); await price(infant, null, 0);
    if (v) for (const [k, amt] of Object.entries(CABIN_PRICE)) { await price(null, v.types[k] ?? "", amt); await price(infant, v.types[k] ?? "", 0); }
    await insertRow(pool, "TripExtra", { id: park, tenantId: t, unitId: u, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 180_000, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, updatedAt: nowD() });
    return { id, opt, t, u, adult, child, infant, park };
  };
  let hmSeq = 0;
  const nextStart = (date: string) => new Date(`${date}T01:00:00Z`).getTime() + (hmSeq++ % 300) * MIN;
  /** รอบเตียงจากฟิกซ์เจอร์ (แถวเตียงตรงฐานด้วย unitsForVersion แบบ l1.3a1 · v = ผังที่รอบชี้) */
  const mkBerthDep = async (v: Ves, p: Prod, date: string, o: { version?: string } = {}): Promise<string> => {
    const ver = o.version ?? v.v1.versionId;
    const rows = await rowsOf(ver); const ufv = DCORE?.unitsForVersion; if (typeof ufv !== "function") throw new AssertFail("deckplan-core ไม่มี unitsForVersion");
    const us = asArr((ufv as AnyFn)(rows));
    const id = rid("dep"), startsAt = new Date(nextStart(date));
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: "OPEN", capacity: us.filter((x) => x.status === "FREE").length, vesselId: v.vessel, deckPlanVersionId: ver, cutoffAt: startsAt, updatedAt: nowD() });
    await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, $1, $2, $3, x.b, x.c, x.s, x.st, 0, now() FROM unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS x(id, b, c, s, st)`,
      [p.t, p.u, id, us.map((x) => String(x.id)), us.map((x) => String(x.berthId)), us.map((x) => String(x.cabinId)), us.map((x) => String(x.sortKey)), us.map((x) => String(x.status))]);
    return id;
  };
  /** รอบนับที่นั่ง (deckPlanVersionId NULL) */
  const mkSeatDep = async (p: Prod, date: string, o: { capacity?: number; sold?: number; status?: string } = {}): Promise<string> => {
    const id = rid("dep"), startsAt = new Date(nextStart(date));
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: o.status ?? "OPEN", capacity: o.capacity ?? 21, sold: o.sold ?? 0, cutoffAt: startsAt, updatedAt: nowD() });
    return id;
  };
  const depRow = async (id: string) => (await q<Rec>(`SELECT id, status, capacity, sold, held, reserved, version, "vesselId" AS ves, "deckPlanVersionId" AS v, "tenantId", "unitId" FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const counters = async (id: string) => { const d = await depRow(id); return [num(d.capacity), num(d.sold), num(d.held), num(d.reserved)]; };
  type URow = { id: string; cab: string; bc: string; kind: string; status: string; holdId: string | null; bookingItemId: string | null; sortKey: string };
  const unitsOf = async (dep: string): Promise<URow[]> => q<URow>(`SELECT u.id, c.code AS cab, b.code AS bc, b."bedKind" AS kind, u.status, u."holdId", u."bookingItemId", u."sortKey" FROM "TripUnit" u JOIN "VesselBerth" b ON b.id = u."berthId" JOIN "VesselCabin" c ON c.id = u."cabinId" WHERE u."departureId" = $1 ORDER BY u."sortKey", u.id`, [dep]);
  /** id ของเตียงในเคบิน (เตียงหลักทั้งหมด · extra ⇒ รวมเตียงเสริม) เรียง sortKey */
  const ids = async (dep: string, cabins: string[], o: { extra?: boolean } = {}) => (await unitsOf(dep)).filter((u) => cabins.includes(u.cab) && (o.extra || u.kind !== "EXTRA")).map((u) => u.id);
  const fpUnits = async (dep: string) => (await q<{ h: string }>(`SELECT md5(string_agg(concat_ws('|', id, status, "holdId", "bookingItemId", "berthId", version), ',' ORDER BY id)) AS h FROM "TripUnit" WHERE "departureId" = $1`, [dep]))[0]?.h ?? "";
  const holdRow = async (id: string) => (await q<Rec>(`SELECT id, status, purpose, "qtyPublic", "qtyAllot", "unitIds", "bookingId", "basketId", "expiresAt", "requestHash" FROM "TripHold" WHERE id = $1`, [id]))[0] ?? {};
  const bkRow = async (id: string) => (await q<Rec>(`SELECT id, status, version, "paidSatang", "refundedSatang", "departureId", "policySnapshot" FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};

  /**
   * ข้อคงที่ §1.1 I-1…I-5 ของรอบเตียง (ตัวช่วยเดียว · เรียกหลังทุกคำสั่ง) — คืนรายการที่ผิด (ว่าง = ผ่าน)
   * I-3 ใช้ departureIntegrity ของ L1.2 กับผังที่รอบชี้ ณ ตอนตรวจ
   */
  let I6COL: boolean | null = null;
  const invOf = async (depId: string): Promise<string[]> => {
    const d = await depRow(depId); const bad: string[] = [];
    if (!d.id) return [`ไม่พบรอบ ${depId}`];
    const us = await q<Rec>(`SELECT id, "berthId", "cabinId", "sortKey", status, "holdId", "bookingItemId", "allotmentId" FROM "TripUnit" WHERE "departureId" = $1`, [depId]);
    const cnt = (s: string) => us.filter((u) => u.status === s).length;
    if (cnt("SOLD") !== num(d.sold)) bad.push(`I-1 SOLD ${cnt("SOLD")} ≠ sold ${String(d.sold)}`);
    if (cnt("HELD") !== num(d.held)) bad.push(`I-1 HELD ${cnt("HELD")} ≠ held ${String(d.held)}`);
    if (cnt("ALLOTTED") !== num(d.reserved)) bad.push(`I-1 ALLOTTED ${cnt("ALLOTTED")} ≠ reserved ${String(d.reserved)}`);
    if (us.filter((u) => u.status !== "BLOCKED").length !== num(d.capacity)) bad.push(`I-1 ไม่ BLOCKED ${us.filter((u) => u.status !== "BLOCKED").length} ≠ capacity ${String(d.capacity)}`);
    const stale = us.filter((u) => (u.status === "FREE" || u.status === "BLOCKED") && (u.holdId !== null || u.bookingItemId !== null));
    if (stale.length) bad.push(`I-2 เตียง FREE/BLOCKED ยังผูก holdId/bookingItemId ${stale.length} แถว`);
    if (us.some((u) => u.status === "HELD" && u.bookingItemId !== null)) bad.push("I-2 เตียง HELD มี bookingItemId");
    // ORACLE-EDIT L1.4a2 (a2-m6 · §4.11): I-6 เตียงที่ไม่ใช่ HELD/SOLD ไม่มี shareSex/paxTypeId — ตรวจเมื่อคอลัมน์มี (ไม่แดงย้อนหลัง)
    if (I6COL === null) I6COL = (await cols("TripUnit")).some((c) => c.column_name === "shareSex");
    if (I6COL) { const n6 = await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "departureId" = $1 AND status NOT IN ('HELD', 'SOLD') AND ("shareSex" IS NOT NULL OR "paxTypeId" IS NOT NULL)`, [depId]); if (n6) bad.push(`I-6 เตียงที่ไม่ใช่ HELD/SOLD มีเพศ/ประเภทคน ${n6} แถว`); }
    const hids = [...new Set(us.filter((u) => u.holdId).map((u) => String(u.holdId)))];
    const holds = new Map((await q<Rec>(`SELECT h.id, h.status, h."unitIds", h."qtyPublic", h."qtyAllot", h."bookingId", b.status AS bst FROM "TripHold" h LEFT JOIN "TripBooking" b ON b.id = h."bookingId" WHERE h.id = ANY($1::text[])`, [hids])).map((h) => [String(h.id), h] as [string, Rec]));
    const items = new Map((await q<Rec>(`SELECT id, "bookingId", active FROM "TripBookingItem" WHERE id = ANY($1::text[])`, [us.filter((u) => u.bookingItemId).map((u) => String(u.bookingItemId))])).map((i) => [String(i.id), i] as [string, Rec]));
    for (const u of us) {
      if (u.status === "HELD") {
        const h = holds.get(String(u.holdId));
        if (!h || h.status !== "ACTIVE" || !strs(h.unitIds).includes(String(u.id))) { bad.push(`I-4 เตียง HELD ${String(u.id).slice(-6)} ไม่ชี้ hold ACTIVE ที่มี id ใน unitIds (${fmt(h ? [h.status, strs(h.unitIds).length] : null)})`); break; }
      }
      if (u.status === "SOLD") {
        const h = holds.get(String(u.holdId));
        if (!h || h.status !== "CONVERTED" || h.bookingId === null || !ACTIVE_BK.includes(String(h.bst))) { bad.push(`I-4 เตียง SOLD ${String(u.id).slice(-6)} ไม่ชี้ hold CONVERTED ของการจอง active (${fmt(h ? [h.status, h.bst] : null)})`); break; }
        if (u.bookingItemId !== null) { const it = items.get(String(u.bookingItemId)); if (!it || it.active !== true || it.bookingId !== h.bookingId) { bad.push(`I-4 เตียง SOLD ชี้บรรทัดที่ไม่ active/ไม่ใช่ของการจอง`); break; } }
      }
    }
    const act = await q<Rec>(`SELECT id, "unitIds", "qtyPublic", "qtyAllot" FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [depId]);
    const sumAct = act.reduce((s, h) => s + num(h.qtyPublic) + num(h.qtyAllot), 0);
    if (sumAct !== num(d.held)) bad.push(`I-5 held ${String(d.held)} ≠ Σ hold ACTIVE ${sumAct}`);
    for (const h of act) { const u = strs(h.unitIds); if (u.length && (u.length !== num(h.qtyPublic) || num(h.qtyAllot) !== 0 || us.filter((x) => x.holdId === h.id && x.status === "HELD").length !== u.length)) { bad.push(`I-5 hold ${String(h.id).slice(-6)} |unitIds| ${u.length} · qtyPublic ${String(h.qtyPublic)} · แถว HELD ไม่ตรง`); break; } }
    if (d.v) {
      const ver = (await q<Rec>(`SELECT status, "vesselId" FROM "VesselDeckPlanVersion" WHERE id = $1`, [d.v]))[0];
      const di = DCORE?.departureIntegrity;
      if (typeof di !== "function") bad.push("ไม่มี departureIntegrity");
      else { const ig = (di as AnyFn)(ver ? { rows: await rowsOf(String(d.v)), vesselOk: ver.vesselId === d.ves, status: ver.status } : null, us, { capacity: num(d.capacity), sold: num(d.sold), held: num(d.held), reserved: num(d.reserved) }); if (ig) bad.push(`I-3 departureIntegrity: ${fmt(ig)}`); }
    }
    return bad;
  };
  const binv = async (depId: string, what = ""): Promise<void> => { const b = await invOf(depId); if (b.length) throw new AssertFail(`${what} ข้อคงที่: ${b.slice(0, 4).join(" · ")}`); };
  // ── ctx ของทางขาย ──
  const SC = (o: { unit?: string; tenant?: string; ch?: string; actor?: Rec; now?: Date } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: o.ch ?? "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: U[o.tenant === tB ? "ob" : "oa"] ?? "x" }, now: o.now ?? NOW, locale: "th" });
  const SCB = (now?: Date) => SC({ tenant: tB, unit: uB, now });
  const PUB = (now?: Date): Rec => SC({ ch: "WEB", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` }, now });
  const key = () => `qck${hex(8)}`;
  const hold = (ctx: Rec, dep: string, unitIds: string[], o: { qty?: number; purpose?: string; bookingId?: string; idem?: string; capKey?: string } = {}) =>
    tsoft("placeHold", ctx, { departureId: dep, qty: o.qty ?? unitIds.length, unitIds, idempotencyKey: o.idem ?? key(), ...(o.purpose ? { purpose: o.purpose } : {}), ...(o.bookingId ? { bookingId: o.bookingId } : {}), ...(o.capKey ? { capKey: o.capKey } : {}) });
  const holdOk = async (ctx: Rec, dep: string, unitIds: string[], o: Parameters<typeof hold>[3] = {}): Promise<string> => String(V(await hold(ctx, dep, unitIds, o), "placeHold เตียง").holdId);
  const sweep = (now: Date, tid = tA) => tsoft("runExpireHolds", now, { tenantIds: [tid] });
  /** runExpireHolds คืน {expired, departures, offered, failed} (ไม่ใช่ {ok}) — สำเร็จ = ไม่ throw + failed ว่าง */
  const sweepOk = (r: Rec, what: string): Rec => { if (r.ok === "THROW" || r.ok === false || asArr(r.failed).length) throw new AssertFail(`${what}: ${fmt(r)}`); return r; };
  const inTx = async (body: (tx: unknown) => Promise<unknown>, tid = tA, uid = uA): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId: tid, unitId: uid })); const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { return R(await tr.call(db, body, { timeout: 60_000, maxWait: 60_000 })); }
    catch (e) { const c = (e as { code?: unknown; details?: unknown }).code; return typeof c === "string" ? { ok: false, code: c, details: (e as { details?: unknown }).details ?? null, thrown: true } : { ok: "THROW", e: errMsg(e) }; }
  };
  /** ยืนยัน hold เตียงผ่านการจอง (ทางเดียวที่ถูกตาม MJ-3(ก)) */
  const convertFor = (holdId: string, bookingId: string, now = NOW) => inTx((tx) => (CAP?.convertHoldForBookingInTx as AnyFn)(tx, SC({ now }), { holdId }, bookingId) as Promise<unknown>);
  const returnInTx = (dep: string, qty: number, bookingId?: string, now = NOW) => inTx((tx) => trf("returnSoldInTx")(tx, SC({ now }), { departureId: dep, qty, ...(bookingId ? { bookingId } : {}) }) as Promise<unknown>);

  // ── การจองด้วยบริการจริง (a3: ห้าม STAND-IN — ไม่มี standIn/berthBooking ในไฟล์นี้ · A3-M1) ──
  const lineOf = (p: Prod, dep: string, a: number): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  let bkN = 0;
  const booker = () => { bkN++; return { name: `ลูกค้าทดสอบ L14 ${bkN}`, phone: `08${String(10_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}` }; };
  const quote = async (ctx: Rec, lines: Rec[]) => V(await tsoft("quoteTrips", ctx, { lines }, {}), "quoteTrips");
  type Bk = { id: string; holdId: string; dep: string; payable: number };
  /** STAFF bookTripsNow (PAY_LATER ⇒ CONFIRMED + hold CONVERTED · PAY_NOW ⇒ HOLD + hold PAYMENT ACTIVE) บนรอบนับที่นั่ง */
  const book = async (p: Prod, dep: string, o: { a?: number; pay?: "PAY_LATER" | "PAY_NOW"; now?: Date } = {}): Promise<Bk> => {
    const ctx = SC({ now: o.now ?? NOW }); const lines = [lineOf(p, dep, o.a ?? 2)];
    const qv = await quote(ctx, lines);
    const v = await tsoft("bookTripsNow", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" } }, {});
    const ref = asArr(okR(v, "bookTripsNow").value)[0] ?? {};
    const id = String(ref.bookingId);
    const h = (await q<{ id: string }>(`SELECT id FROM "TripHold" WHERE "bookingId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [id]))[0]?.id ?? "";
    const snap = R((await bkRow(id)).policySnapshot);
    return { id, holdId: h, dep, payable: num(R(snap.totals).payableSatang) };
  };
  const refundFlow = async (b: Bk, now = at(2 * HOUR)): Promise<Rec> => {
    const ctx = SC({ now });
    const r = V(await tsoft("requestTripRefund", ctx, { bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `r${hex(6)}` }), "requestTripRefund");
    if (r.status === "QUOTED") V(await tsoft("decideTripRefund", ctx, { requestId: r.requestId, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }), "decideTripRefund");
    return tsoft("executeTripRefund", ctx, { requestId: r.requestId, idempotencyKey: `x${hex(6)}` });
  };
  // ORACLE-EDIT L1.4a1a r1 (ผู้เขียนข้อสอบ · ตรวจกับโค้ดแล้ว): บริการยกเลิกรอบนับ confirmBookings เฉพาะการจองที่ขายแล้ว (cancel-departure.ts:53 SOLD · :231–232)
  //   เดิมนับ HOLD/PENDING ด้วย ⇒ C-3 ได้ BOOKINGS_CHANGED ก่อนถึงทางปล่อยเตียง (ข้อสอบผิด · ผู้สร้างรายงานถูก)
  const confirmBookingsOf = (dep: string) => n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1 AND status = ANY($2::text[])`, [dep, ["CONFIRMED", "PART_PAID", "PAID"]]);
  const cancelDep = async (dep: string, now = at(HOUR)) => fsoft(TR?.cancelDepartureWithBookings, "cancelDepartureWithBookings", OA(), { unitId: uA, departureId: dep, expectedVersion: num((await depRow(dep)).version), kind: "EXTERNAL", reason: "พายุเข้า ทดสอบยกเลิกรอบ", confirmBookings: await confirmBookingsOf(dep), idempotencyKey: `cd${hex(6)}` }, { now });
  const revOf = async (vid: string) => Number((await q<{ r: number }>(`SELECT revision AS r FROM "VesselDeckPlanVersion" WHERE id = $1`, [vid]))[0]?.r ?? 0);
  const preview = (vid: string) => fsoft(DPL?.previewImpact, "previewImpact", OA(), { unitId: uA, versionId: vid, effectiveFrom: EFF2 });
  const publishV = async (vid: string, o: { pin?: string[]; token?: string } = {}) => fsoft(DPL?.publishVersion, "publishVersion", OA(), { unitId: uA, versionId: vid, expectedRevision: await revOf(vid), idempotencyKey: `qc-${hex(8)}`, effectiveFrom: EFF2, ...(o.token ? { impactToken: o.token } : {}), pin: (o.pin ?? []).map((departureId) => ({ departureId })) });
  const retireV = (vid: string) => fsoft(DPL?.retireVersion, "retireVersion", OA(), { unitId: uA, versionId: vid, idempotencyKey: `qc-${hex(8)}` });
  const depImpact = (r: Rec, dep: string) => asArr(R(r.report).departures).find((x) => x.departureId === dep) ?? {};
  /** ตรวจรูป {ok} ของการถือที่แพ้: BERTH_TAKEN เท่านั้น */
  const taken = (r: Rec, what: string) => failR(r, "BERTH_TAKEN", what);

  // ═══════════════ ตัวช่วยของรอบ a1b ═══════════════
  let VES: Ves | null = null; let PRD: Prod | null = null;
  const fx = async () => { needSetup(); if (!VES) VES = await mkVes("FX"); if (!PRD) PRD = await mkProd(VES); return { v: VES, p: PRD }; };
  let dateN = 0;
  const nextDate = () => `2027-05-${pad(10 + (dateN++ % 18), 2)}`;
  /** id VesselCabin ของผังที่รอบชี้ ตามรหัสเคบิน */
  const cab = async (dep: string, code: string): Promise<string> => (await q<{ id: string }>(`SELECT c.id FROM "VesselCabin" c JOIN "TripDeparture" d ON d."deckPlanVersionId" = c."versionId" WHERE d.id = $1 AND c.code = $2`, [dep, code]))[0]?.id ?? `nocab-${code}`;
  const cabs = async (dep: string, codes: string[]) => Promise.all(codes.map((c) => cab(dep, c)));
  type Pax = { a?: number; c?: number; i?: number };
  const paxOf = (p: Prod, x: Pax): Rec[] => [[p.adult, x.a ?? 0], [p.child, x.c ?? 0], [p.infant, x.i ?? 0]].filter(([, n]) => Number(n) > 0).map(([paxTypeId, qty]) => ({ paxTypeId, qty }));
  /** บรรทัดเตียง (SN-1): เหมาเคบิน (wholeCabinIds) + เตียงเสริม (unitIds) */
  const bl = (p: Prod, dep: string, wholeCabinIds: string[], x: Pax = { a: 2 }, o: { unitIds?: string[]; extras?: Rec[]; promo?: string } = {}): Rec => ({
    productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: paxOf(p, x), ...(wholeCabinIds.length ? { wholeCabinIds } : {}), ...(o.unitIds ? { unitIds: o.unitIds } : {}), extras: o.extras ?? [], ...(o.promo ? { promoCode: o.promo } : {}),
  });
  const tl = (p: Prod, dep: string, a = 2): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  const qt = (ctx: Rec, lines: Rec[]) => tsoft("quoteTrips", ctx, { lines }, {});
  const qtl = (ctx: Rec, line: Rec) => fsoft(PRC?.quoteTripLine ?? TR?.quoteTripLine, "quoteTripLine", ctx, line, {});
  type HB = { r: Rec; v: Rec; q: Rec; lines: Rec[]; key: string; ctx: Rec };
  const holdB = async (ctx: Rec, lines: Rec[], o: { key?: string; purpose?: "SHOP_CONFIRM"; split?: boolean; q?: Rec; token?: string } = {}): Promise<HB> => {
    const qv = o.q ?? V(await qt(ctx, lines), "quoteTrips");
    const key = o.key ?? `h${hex(6)}`;
    const r = await tsoft("holdTrips", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: key, ...(o.purpose ? { holdPurpose: o.purpose } : {}), ...(o.split ? { acceptSplit: true } : {}), ...(o.token ? { basketToken: o.token } : {}) }, {});
    return { r, v: R(r.value), q: qv, lines, key, ctx };
  };
  const holdBOk = async (ctx: Rec, lines: Rec[], o: Parameters<typeof holdB>[2] = {}): Promise<HB> => { const h = await holdB(ctx, lines, o); okR(h.r, "holdTrips"); return h; };
  const confirmB = async (h: HB, o: { ctx?: Rec; pay?: "PAY_LATER" | "PAY_NOW"; lines?: Rec[]; q?: Rec | null; onExpired?: "REHOLD"; split?: boolean; key?: string } = {}): Promise<Rec> => {
    const ctx = o.ctx ?? h.ctx; const lines = o.lines ?? h.lines;
    const qv = o.q === null ? h.q : (o.q ?? V(await qt(ctx, lines), "quoteTrips (ยืนยัน)"));
    return tsoft("confirmTrips", ctx, { basketId: h.v.basketId, holdIds: h.v.holdIds, idempotencyKey: o.key ?? `c${hex(6)}`, quoteId: qv.quoteId, quote: { lines }, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" }, ...(o.onExpired ? { onExpired: o.onExpired } : {}), ...(o.split ? { acceptSplit: true } : {}) }, {});
  };
  const bookNowB = async (ctx: Rec, lines: Rec[], o: { split?: boolean; q?: Rec; pay?: "PAY_LATER" | "PAY_NOW" } = {}): Promise<Rec> => {
    const qv = o.q ?? V(await qt(ctx, lines), "quoteTrips");
    return tsoft("bookTripsNow", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" }, ...(o.split ? { acceptSplit: true } : {}) }, {});
  };
  const refs = (r: Rec) => asArr(r.value);
  const basketRows = async (basketId: unknown) => q<Rec>(`SELECT id, status FROM "TripBooking" WHERE "basketId" = $1 ORDER BY id`, [String(basketId)]);
  const holdsOfBasket = async (basketId: unknown) => q<Rec>(`SELECT id, status, purpose, "unitIds", "qtyPublic", "expiresAt", "bookingId", "departureId" FROM "TripHold" WHERE "basketId" = $1 ORDER BY id`, [String(basketId)]);
  const nBaskets = () => n1(`SELECT count(*)::int AS n FROM "SellBasket" WHERE "tenantId" = $1`, [tA]);
  const nHolds = () => n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "tenantId" = $1`, [tA]);
  const nBookings = () => n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tA]);
  /** ไม่มีการเขียน: ตะกร้า/hold/การจอง/เตียง/ตัวนับเท่าเดิม */
  const snap = async (deps: string[]) => JSON.stringify([await nBaskets(), await nHolds(), await nBookings(), ...(await Promise.all(deps.map(async (d) => [await fpUnits(d), await counters(d)])))]);
  const sameSnap = async (s0: string, deps: string[], what: string) => eq(await snap(deps), s0, `${what}: มีการเขียน`);
  /** ผลแกนจริง: loadPricingInput ของบรรทัดที่ไม่มีเตียง + cabinTypeId → resolveTripPrice (ฟังก์ชันบริสุทธิ์ของแกน) */
  const coreOf = async (ctx: Rec, line: Rec, cabinTypeId: string | null): Promise<Rec> => {
    const lpi = PRC?.loadPricingInput, rtp = PCORE?.resolveTripPrice; if (typeof lpi !== "function" || typeof rtp !== "function") throw new AssertFail("ไม่มี loadPricingInput/resolveTripPrice");
    const { wholeCabinIds: _w, unitIds: _u, ...plain } = line;
    const li = R(await (lpi as AnyFn)(ctx, plain, {})); if (li.ok !== true) throw new AssertFail(`loadPricingInput: ${fmt(li)}`);
    const input = { ...R(li.value), ...(cabinTypeId ? { cabinTypeId } : {}) };
    const r = R((rtp as AnyFn)(input)); if (r.ok !== true) return r;
    return R(r.value);
  };
  const moneyView = (pq: Rec) => ({ totals: pq.totals, items: asArr(pq.items).map((i) => [i.kind, i.itemRef ?? i.label, i.qty, i.unitMinor, i.amountSatang, i.vatSatang ?? null]) });
  const ctOf = async (dep: string, code: string) => (await q<{ t: string }>(`SELECT c."cabinTypeId" AS t FROM "VesselCabin" c JOIN "TripDeparture" d ON d."deckPlanVersionId" = c."versionId" WHERE d.id = $1 AND c.code = $2`, [dep, code]))[0]?.t ?? "";
  const extraUnit = async (dep: string, cabCode: string) => (await unitsOf(dep)).find((u) => u.cab === cabCode && u.kind === "EXTRA")?.id ?? "";
  /** PRICE_MISSING ของแกน = VALIDATION details.reason PRICE_MISSING (หรือรหัสตรง) */
  const priceMissing = (r: Rec, what: string) => { if (!(r.ok === false && (r.code === "PRICE_MISSING" || reasonOf(r) === "PRICE_MISSING"))) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง PRICE_MISSING`); };
  const quoteLinePayable = (qv: Rec, i: number) => asArr(asArr(qv.lines)[i]?.items).reduce((s, it) => s + num(R(it.amount).satang), 0);

  // ═══════════════ ตัวช่วยของรอบ a2 ═══════════════
  const SEXRE = /berthSex|shareSex|"sex"\s*:/;
  type Sex = "M" | "F" | "X";
  const t31 = (dep: string, value: string) => setS(tA, "oa", [{ key: "trips.pax.cabinSharing", scope: "DEPARTURE", scopeId: dep, value }]);
  const sw = (dep: string, on: boolean) => setS(tA, "oa", [{ key: "trips.pax.cabinShareBySex", scope: "DEPARTURE", scopeId: dep, value: on }]);
  /** รอบเตียงพร้อมกติกาแชร์ (ตั้งค่าระดับรอบ ⇒ ข้อไม่รบกวนกัน) */
  const shareDep = async (mode: "SAME_GENDER" | "ANY" | "SHOP_CONFIRM", on = false, o: { v?: Ves; p?: Prod } = {}) => {
    const f = o.v && o.p ? { v: o.v, p: o.p } : await fx(); const d = await mkBerthDep(f.v, f.p, nextDate()); await t31(d, mode); await sw(d, on); return { ...f, d };
  };
  const berthOf = async (dep: string, cabin: string, bc: string) => (await unitsOf(dep)).find((u) => u.cab === cabin && u.bc === bc)?.id ?? "";
  const sexMap = (ids2: string[], s: Sex | Sex[]): Rec[] => ids2.map((unitId, i) => ({ unitId, sex: Array.isArray(s) ? s[i] : s }));
  /** placeHold แยกเตียง (SN-1 a2: holdInput.berthSex/confirmShare/extraBerthPaxTypeId) */
  const holdS = (dep: string, unitIds: string[], o: { sex?: Sex | Sex[]; confirm?: boolean; purpose?: string; ctx?: Rec; bookingId?: string } = {}) =>
    tsoft("placeHold", o.ctx ?? SC(), { departureId: dep, qty: unitIds.length, unitIds, idempotencyKey: key(), ...(o.sex ? { berthSex: sexMap(unitIds, o.sex) } : {}), ...(o.confirm ? { confirmShare: true } : {}), ...(o.purpose ? { purpose: o.purpose } : {}), ...(o.bookingId ? { bookingId: o.bookingId } : {}) });
  /** บรรทัด BERTH ของตะกร้า (unitIds เตียงหลัก · ไม่มี wholeCabinIds) */
  const sl = (p: Prod, dep: string, unitIds: string[], x: Pax = { a: 1 }, o: { sex?: Sex | Sex[]; confirm?: boolean } = {}): Rec => ({
    productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: paxOf(p, x), unitIds, extras: [], ...(o.sex ? { berthSex: sexMap(unitIds, o.sex) } : {}), ...(o.confirm ? { confirmShare: true } : {}),
  });
  const sexOf = async (dep: string) => Object.fromEntries((await q<Rec>(`SELECT id, "shareSex" FROM "TripUnit" WHERE "departureId" = $1`, [dep])).map((r) => [String(r.id), r.shareSex ?? null]));
  const unitCols = async (id: string) => (await q<Rec>(`SELECT status, "shareSex", "paxTypeId" FROM "TripUnit" WHERE id = $1`, [id]))[0] ?? {};

  // ═══════════════ ตัวช่วยของรอบ a3 ═══════════════
  const LATE_AT = at(2 * HOUR);
  const GA = (): Rec => ({ tenantId: tA, unitId: uA, tz: "Asia/Bangkok" });
  const GB = (): Rec => ({ tenantId: tB, unitId: uB, tz: "Asia/Bangkok" });
  const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
  /** คีย์ของ hold ที่ฟื้น = "late_"+sha40 ผ่านตัวกำหนดขอบเขตของ insertHoldInTx (st:<ผู้รับเงิน>:<คีย์>@<หน่วย> · วัดจากทางทัวร์ PC-4) */
  const lateHoldKey = (bookingId: string, idem: string) => `st:${U.oa}:late_${sha256(`late:${uA}:${bookingId}:${idem}`).slice(0, 40)}@${uA}`;
  type LB = { id: string; dep: string; holdId: string; unitIds: string[]; payable: number; seats: number; v: Ves; p: Prod };
  /**
   * ฟิกซ์เจอร์การจองที่หมดเวลาบนรอบเตียง (A3-M1 · ทางจริง): bookTripsNow STAFF/COUNTER PAY_NOW (เหมาเคบิน wholeCabinIds [+ เตียงเสริม] หรือบรรทัด BERTH) ณ at0
   * → hold PAYMENT ACTIVE มี unitIds → runExpireHolds ณ sweepAt ⇒ การจอง EXPIRED · hold EXPIRED (unitIds คงอยู่) · เตียง FREE
   */
  const lateBooking = (o: { cabins?: string[]; extra?: boolean; a?: number; split?: [string, string][]; d?: string; v?: Ves; p?: Prod; at0?: number; sweepAt?: number } = {}): Promise<LB> => fixt("การจองหมดเวลาบนรอบเตียง (bookTripsNow PAY_NOW → กวาด)", async () => {
    const f = o.v && o.p ? { v: o.v, p: o.p } : await fx();
    const d = o.d ?? (await mkBerthDep(f.v, f.p, nextDate()));
    const now = at(o.at0 ?? 0);
    let line: Rec; let seats: number;
    if (o.split) { const us: string[] = []; for (const [c, b] of o.split) us.push(await berthOf(d, c, b)); line = sl(f.p, d, us, { a: us.length }); seats = us.length; }
    else { const cabins = o.cabins ?? ["D1"]; const ex = o.extra ? [await extraUnit(d, cabins[0] ?? "")] : undefined; line = bl(f.p, d, await cabs(d, cabins), { a: o.a ?? 2 }, ex ? { unitIds: ex } : {}); seats = o.a ?? 2; }
    const ref = refs(okR(await bookNowB(SC({ now }), [line], { pay: "PAY_NOW" }), "bookTripsNow PAY_NOW"))[0] ?? {};
    const id = String(ref.bookingId); eq(ref.status, "HOLD", "สถานะหลังจอง");
    const h = (await q<Rec>(`SELECT id, "unitIds", status, purpose FROM "TripHold" WHERE "bookingId" = $1 ORDER BY "createdAt" DESC, id DESC LIMIT 1`, [id]))[0] ?? {};
    ok(h.status === "ACTIVE" && h.purpose === "PAYMENT" && strs(h.unitIds).length === seats, `hold ของการจอง ${fmt(h)}`);
    sweepOk(await sweep(at(o.sweepAt ?? (o.at0 ?? 0) + 30 * MIN)), "กวาด");
    const bk = await bkRow(id); eq([bk.status, (await holdRow(String(h.id))).status], ["EXPIRED", "EXPIRED"], "หมดเวลา");
    return { id, dep: d, holdId: String(h.id), unitIds: sorted(strs(h.unitIds)), payable: num(R(R(bk.policySnapshot).totals).payableSatang), seats, v: f.v, p: f.p };
  });
  /** การจองทัวร์คู่เทียบ (รอบนับที่นั่ง · ทางเดิม W1.4) หมดเวลาแล้ว */
  const tourExpired = (p?: Prod): Promise<LB> => fixt("การจองทัวร์หมดเวลา", async () => {
    const f = await fx(); const pp = p ?? f.p; const dep = await mkSeatDep(pp, nextDate()); const b = await book(pp, dep, { pay: "PAY_NOW" });
    sweepOk(await sweep(at(30 * MIN)), "กวาด"); eq((await bkRow(b.id)).status, "EXPIRED", "หมดเวลา");
    return { id: b.id, dep, holdId: b.holdId, unitIds: [], payable: b.payable, seats: 2, v: f.v, p: pp };
  });
  const lateIn = async (b: { id: string; payable: number }, o: { amount?: number; key?: string; ref?: string } = {}): Promise<Rec> => ({ unitId: uA, bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), amountSatang: o.amount ?? b.payable, tender: "TRANSFER", reference: o.ref ?? `L14A3 ${hex(4)}`, idempotencyKey: o.key ?? `lt${hex(8)}` });
  const acceptRaw = (input: Rec, now = LATE_AT, ctx: Rec = OA()) => fsoft(TR?.acceptLatePayment, "acceptLatePayment", ctx, input, { now });
  const quoteRaw = (bookingId: string, amount?: number, now = LATE_AT, ctx: Rec = OA()) => fsoft(TR?.quoteLatePayment, "quoteLatePayment", ctx, { unitId: uA, bookingId, ...(amount !== undefined ? { amountSatang: amount } : {}) }, { now });
  type QPair = { what: string; berth: boolean; pred: unknown[]; act: unknown[]; left: number; seats: number };
  const QPAIRS: QPair[] = [];
  /** ทำนาย (quoteLatePayment ยอดเดียวกัน) แล้วรับจริง — จดคู่ให้ Q-5 */
  const lateQA = async (what: string, b: { id: string; payable: number; unitIds?: string[] }, o: { amount?: number; key?: string; ref?: string } = {}, now = LATE_AT) => {
    const inp = await lateIn(b, o); const qr = await quoteRaw(b.id, num(inp.amountSatang), now); const r = await acceptRaw(inp, now);
    if (qr.ok === true && r.ok === true) { const qv = R(qr.value), rv = R(r.value); QPAIRS.push({ what, berth: (b.unitIds ?? []).length > 0, pred: [R(qv.predicted).outcome, R(qv.predicted).reason ?? null], act: [rv.outcome, rv.reason ?? null], left: num(qv.seatsLeftNow), seats: num(qv.seats) }); }
    return { inp, q: qr, r };
  };
  const unitRows = async (idsX: string[]) => q<Rec>(`SELECT id, status, "holdId", "bookingItemId", "shareSex", "paxTypeId" FROM "TripUnit" WHERE id = ANY($1::text[]) ORDER BY id`, [idsX]);
  const holdsOfBk = async (bid: string) => q<Rec>(`SELECT id, status, purpose, "unitIds", "qtyPublic", "qtyAllot", "bookingId", "idempotencyKey" FROM "TripHold" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const moneyOf = async (bid: string) => q<Rec>(`SELECT kind, "amountSatang", "dueId" FROM "TripMoneyEvent" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const refundsOf = async (bid: string) => q<Rec>(`SELECT id, status, "amountSatang", computed FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const noIntegrity = (rs: Rec[], what: string) => { for (const r of rs) if (/INTEGRITY|LATE_REVIVE_HOLD_FAILED/.test(JSON.stringify(r))) throw new AssertFail(`${what}: เกิด INTEGRITY ${fmt(r)}`); };
  /** ผล REVIVED บนรอบเตียงครบสัญญา SN-5 + ข้อคงที่ */
  const revivedOk = async (b: LB, r: Rec, inp: Rec, what: string, o: { status?: string } = {}): Promise<{ val: Rec; newHold: string }> => {
    const val = V(r, what); eq([val.outcome, val.reason ?? null, val.replayed], ["REVIVED", null, false], `${what}: ผล`);
    if (o.status) eq(val.status, o.status, `${what}: สถานะ`);
    eq((await bkRow(b.id)).status, val.status, `${what}: สถานะการจองตรงผล`);
    const hs = await holdsOfBk(b.id); const old = hs.find((h) => h.id === b.holdId); const nw = hs.filter((h) => h.id !== b.holdId);
    eq(old ? [old.status, sorted(strs(old.unitIds))] : null, ["EXPIRED", b.unitIds], `${what}: hold เดิมไม่ถูกแตะ`);
    eq(nw.length, 1, `${what}: hold ใหม่ 1 ตัว ${fmt(nw)}`);
    const h = nw[0] ?? {};
    eq([h.status, h.purpose, sorted(strs(h.unitIds)), num(h.qtyPublic), num(h.qtyAllot), h.idempotencyKey], ["CONVERTED", "PAYMENT", b.unitIds, b.unitIds.length, 0, lateHoldKey(b.id, String(inp.idempotencyKey))], `${what}: hold ใหม่`);
    const us = await unitRows(b.unitIds); eq(us.length, b.unitIds.length, `${what}: เตียงเดิมครบ`);
    eq(us.map((u) => [u.status, u.holdId, u.shareSex ?? null, u.paxTypeId ?? null]), us.map(() => ["SOLD", h.id, null, null]), `${what}: เตียงเดิม SOLD ผูก hold ใหม่ · ไม่มีเพศ/ประเภทคน`);
    const items = us.map((u) => u.bookingItemId); ok(items.length > 0 && items.every((x) => x !== null), `${what}: bookingItemId ว่าง ${fmt(items)}`);
    const its = await q<Rec>(`SELECT id, "bookingId", active, kind FROM "TripBookingItem" WHERE id = ANY($1::text[])`, [[...new Set(items.map(String))]]);
    ok(its.length === new Set(items.map(String)).size && its.every((i) => i.bookingId === b.id && i.active === true && i.kind === "SEAT"), `${what}: บรรทัดที่ผูก ${fmt(its)}`);
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "holdId" = $1 AND NOT (id = ANY($2::text[]))`, [h.id, b.unitIds]), 0, `${what}: hold ใหม่ไม่ผูกเตียงอื่น`);
    await binv(b.dep, what);
    return { val, newHold: String(h.id) };
  };
  /** เงินของผล REFUND (SN-6) */
  const refundMoneyOk = async (b: { id: string }, val: Rec, amount: number, what: string) => {
    eq((await moneyOf(b.id)).map((e) => [e.kind, num(e.amountSatang), e.dueId]), [["RECEIVED", amount, null]], `${what}: ใบรับไม่ผูกงวด 1 แถว`);
    eq((await refundsOf(b.id)).map((x) => [x.status, num(x.amountSatang), R(x.computed).path, x.id]), [["QUOTED", amount, "LATE_PAYMENT", val.refundRequestId]], `${what}: คำขอคืนเต็ม`);
    eq([(await bkRow(b.id)).status, num(val.refundSatang), val.status], ["EXPIRED", amount, "EXPIRED"], `${what}: การจองคง EXPIRED · ยอดคืน`);
  };
  /** ผล REFUND บนรอบเตียง: เหตุ · เงิน · ไม่มี hold ใหม่ · เตียง/ตัวนับไม่ถูกแตะ · ข้อคงที่ */
  const refundOk = async (b: LB, r: Rec, inp: Rec, reason: string | string[], fp0: string, c0: number[], what: string): Promise<Rec> => {
    noIntegrity([r], what);
    const val = V(r, what); const rs = typeof reason === "string" ? [reason] : reason;
    ok(val.outcome === "REFUND" && rs.includes(String(val.reason)), `${what}: ได้ ${fmt([val.outcome, val.reason])} ต้อง REFUND ${rs.join("|")}`);
    await refundMoneyOk(b, val, num(inp.amountSatang), what);
    eq((await holdsOfBk(b.id)).length, 1, `${what}: ไม่มี hold ใหม่`);
    eq([await fpUnits(b.dep), await counters(b.dep)], [fp0, c0], `${what}: เตียง/ตัวนับไม่ถูกแตะ`);
    await binv(b.dep, what);
    return val;
  };
  const state0 = async (dep: string) => ({ fp: await fpUnits(dep), c: await counters(dep) });

  // ═══════════════ ตัวช่วยของรอบ L1.5 a1a ═══════════════
  const sqlOf = async <T,>(f: () => Promise<T>): Promise<{ r: T; sql: string[] }> => { sqlLog.length = 0; logging = true; let r: T; try { r = await f(); } finally { logging = false; } return { r, sql: [...sqlLog] }; };
  const MAIN_D = 3_290_000, PARK = 180_000;
  const IMG03 = { payable: 6_940_000, deposit: 1_974_000, balance: 4_966_000 }; // ภาพ 03 · README :34
  let laN = 0;
  /** วันเดินทางกรกฎาคม 2027 (> 60 วันจาก NOW 1 เม.ย. ⇒ มีงวดมัดจำ + ส่วนที่เหลือ) */
  const laDate = () => `2027-07-${pad(1 + (laN++ % 28), 2)}`;
  const ckey = () => `ck_${hex(20)}`;
  const PUBC = (o: { now?: Date; ch?: string; ck?: string; tenant?: string; unit?: string } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: o.ch ?? "WEB", actor: { kind: "PUBLIC", clientKey: o.ck ?? ckey() }, now: o.now ?? NOW, locale: "th" });
  const AGC = (): Rec => ({ tenantId: tA, unitId: uA, channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: rid("acc"), agentUserId: rid("au") }, now: NOW, locale: "th" });
  let LAV: Ves | null = null; let LAP: Prod | null = null;
  const lafx = async () => { needSetup(); if (!LAV) LAV = await fixt("เรือ LA", () => mkVes("LA")); if (!LAP) LAP = await fixt("สินค้า LA ACTIVE", () => mkProd(LAV, { status: "ACTIVE" })); return { v: LAV as Ves, p: LAP as Prod }; };
  const laDep = async () => { const f = await lafx(); const d = await fixt("รอบเตียง", () => mkBerthDep(f.v, f.p, laDate())); return { ...f, d }; };
  const bt = () => randomBytes(32).toString("base64url");
  type PH = { r: Rec; v: Rec; q: Rec; lines: Rec[]; ctx: Rec; token: string; qr: Rec };
  /** ทางตะกร้าของ PUBLIC (รูป platform/trips-book.ts:810–:835): quoteTrips → holdTrips (basketToken) */
  const pubHold = async (ctx: Rec, lines: Rec[], o: { token?: string; key?: string } = {}): Promise<PH> => {
    const token = o.token ?? bt();
    const qr = await qt(ctx, lines);
    if (qr.ok !== true) return { r: qr, v: {}, q: {}, lines, ctx, token, qr };
    const qv = R(qr.value);
    const r = await tsoft("holdTrips", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: o.key ?? `bh_${hex(8)}`, basketToken: token }, {});
    return { r, v: R(r.value), q: qv, lines, ctx, token, qr };
  };
  const pubHoldOk = async (ctx: Rec, lines: Rec[], what: string): Promise<PH> => { const h = await pubHold(ctx, lines); okR(h.qr, `${what}: quoteTrips`); okR(h.r, `${what}: holdTrips`); return h; };
  const pubConfirm = (h: PH, o: { now?: Date; key?: string; onExpired?: string; booker?: Rec } = {}) =>
    tsoft("confirmTrips", o.now ? { ...h.ctx, now: o.now } : h.ctx, { holdIds: h.v.holdIds, basketId: h.v.basketId, basketToken: h.token, quote: { lines: h.lines }, quoteId: h.q.quoteId, idempotencyKey: o.key ?? `bc_${hex(8)}`, booker: o.booker ?? booker(), pay: { method: "PAY_NOW" }, ...(o.onExpired ? { onExpired: o.onExpired } : {}) }, {});
  /** การจองสาธารณะเหมาเคบินที่ยืนยันแล้ว (สถานะ HOLD รอชำระ) */
  const pubBooking = async (cabins: string[], o: { d?: string; a?: number } = {}) => {
    const f = o.d ? { ...(await lafx()), d: o.d } : await laDep();
    const h = await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, cabins), { a: o.a ?? 2 * cabins.length })], "จองสาธารณะ");
    const c = await pubConfirm(h); const ref = asArr(okR(c, "confirmTrips PUBLIC").value)[0] ?? {};
    return { ...f, h, id: String(ref.bookingId), ref };
  };
  const pubHoldsOf = (dep: string) => q<Rec>(`SELECT id, "qtyPublic", "unitIds", "idempotencyKey", status FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE' AND left("idempotencyKey", 4) = 'pub:'`, [dep]);
  const closedCh = (r: Rec, what: string) => failR(r, "SLOT_CLOSED", what, "BERTH_CHANNEL_CLOSED");
  const touchesBerth = (sql: string[]) => sql.filter((x) => /"TripUnit"|"VesselCabin"|"VesselBerth"/.test(x)).length;
  /** สินค้าทัวร์ ACTIVE (คู่เทียบทาง N) */
  let TOUR: Prod | null = null;
  const tourP = async (): Promise<Prod> => {
    if (TOUR) return TOUR;
    needSetup();
    TOUR = await fixt("สินค้าทัวร์ ACTIVE", async () => {
      const id = rid("prd"), opt = rid("opt"), adult = rid("pt");
      await insertRow(pool, "TripProduct", { id, tenantId: tA, unitId: uA, slug: `l15t-${hex(5)}`, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: "ทัวร์ทดสอบ L1.5", en: "QC tour" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: null, updatedAt: nowD() });
      await insertRow(pool, "TripOption", { id: opt, tenantId: tA, unitId: uA, productId: id, name: JSON.stringify({ th: "รอบเช้า" }), durationMin: 480, nights: 0, sortOrder: 1, active: true, updatedAt: nowD() });
      await insertRow(pool, "TripPaxType", { id: adult, tenantId: tA, unitId: uA, productId: id, code: "ADULT", label: JSON.stringify({ th: "ผู้ใหญ่", en: "Adult" }), countsCapacity: true, active: true, sortOrder: 0, updatedAt: nowD() });
      await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: id, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 150_000, weekdayMask: null, priority: 0, updatedAt: nowD() });
      return { id, opt, t: tA, u: uA, adult, child: adult, infant: adult, park: "" };
    });
    return TOUR;
  };
  const tline = (p: Prod, dep: string, a = 2): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  const resOf = (r: Rec) => [r.ok, r.code ?? null, reasonOf(r) || null];
  /** ค่าตรึงจากฐาน @1b8245951 (OC-3) — วัดรอบ 0 */
  const PINS: Record<string, { sql: number; res: unknown[] }> = {
    liffQuote: { sql: 3, res: [false, "SLOT_CLOSED", "BERTH_CHANNEL_CLOSED"] }, embedQuote: { sql: 3, res: [false, "SLOT_CLOSED", "BERTH_CHANNEL_CLOSED"] }, posQuote: { sql: 3, res: [false, "SLOT_CLOSED", "BERTH_CHANNEL_CLOSED"] }, agentQuote: { sql: 3, res: [false, "SLOT_CLOSED", "BERTH_CHANNEL_CLOSED"] },
    tourQuote: { sql: 14, res: [true, null, null] }, tourHold: { sql: 48, res: [true, null, null] }, staffWholeHold: { sql: 49, res: [true, null, null] },
  };
  const pinned = (k: string, sql: string[], r: Rec) => {
    const p = PINS[k]; INFO.push(`PIN ${k}: sql ${sql.length} · res ${fmt(resOf(r))}`);
    if (!p || p.sql < 0) throw new AssertFail(`ยังไม่ตรึงค่า ${k} (วัดได้ sql ${sql.length} · ${fmt(resOf(r))})`);
    eq([sql.length, resOf(r)], [p.sql, p.res], `${k} เท่าฐาน`);
  };
  let warmed = false;
  const warm = async () => {
    if (warmed) return; warmed = true;
    await fixt("อุ่นทาง", async () => {
      const f = await laDep(); const t = await tourP(); const td = await mkSeatDep(t, laDate());
      await qt(PUBC({ ch: "LIFF" }), [bl(f.p, f.d, await cabs(f.d, ["D1"]))]); await qt(PUBC({ ch: "EMBED" }), [bl(f.p, f.d, await cabs(f.d, ["D1"]))]);
      await qt(SC({ ch: "POS" }), [bl(f.p, f.d, await cabs(f.d, ["D1"]))]); await qt(AGC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))]);
      await pubHold(PUBC(), [tline(t, td)]); await holdB(SC(), [bl(f.p, f.d, await cabs(f.d, ["D2"]))]);
    });
  };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม: facade · ภาพ 03 ผ่านทางจริง (STAFF) · ทางทัวร์ PUBLIC · สองการเชื่อมต่อ · ตัวตรวจข้อคงที่กัด");
  await st("PC-1", "facade/โมดูลมีครบ (quoteTrips holdTrips confirmTrips bookTripsNow placeHold runExpireHolds runPaymentDue recordTripPayment acceptLatePayment executeTripRefund · berths.berthChannelOpen · deckplan-core.unitsForVersion/departureIntegrity)", () => {
    for (const n of ["quoteTrips", "holdTrips", "confirmTrips", "bookTripsNow", "placeHold", "runExpireHolds", "runPaymentDue", "recordTripPayment", "acceptLatePayment", "executeTripRefund"]) trf(n);
    ok(typeof BER?.berthChannelOpen === "function", `berths ไม่มี berthChannelOpen (${BERI.err.slice(0, 80)})`);
    for (const n of ["unitsForVersion", "departureIntegrity"]) ok(typeof DCORE?.[n] === "function", `deckplan-core ไม่มี ${n}`);
  });
  await st("PC-2", `ภาพ 03 ผ่านทางจริงของพนักงาน: เหมา D1 2 ผู้ใหญ่ ⇒ ยอด ${IMG03.payable} · งวด DEPOSIT ${IMG03.deposit} ตอนจอง + BALANCE ${IMG03.balance} ครบ 23:59 เวลาร้านของวันเดินทาง − 60`, async () => {
    const f = await laDep(); const qv = V(await qt(SC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))]), "quoteTrips STAFF");
    eq(num(R(R(qv.totals).payable).satang), IMG03.payable, "ยอดรวม");
    const ds = asArr(qv.paymentSchedule ?? qv.dues).map((x) => [x.kind, num(R(x.amount).satang || x.amountSatang)]);
    eq(ds, [["DEPOSIT", IMG03.deposit], ["BALANCE", IMG03.balance]], "งวด");
  });
  await st("PC-3", "ทางทัวร์ PUBLIC ทำงานบนฐาน: quote → hold (basketToken) → confirm ⇒ การจอง HOLD + publicToken", async () => {
    const t = await tourP(); const td = await mkSeatDep(t, laDate());
    const h = await pubHoldOk(PUBC(), [tline(t, td)], "ทัวร์"); const c = V({ ok: true, value: R(asArr(okR(await pubConfirm(h), "confirm ทัวร์").value)[0]) }, "ref");
    eq([c.status, typeof c.publicToken], ["HOLD", "string"], "การจองสาธารณะ");
  });
  await st("PC-4", "สองการเชื่อมต่อกัดจริง: ตัวขวางถือ 1a ⇒ holdTrips STAFF เหมาเคบินรอ (pg_stat_activity Lock) → ปล่อย ⇒ สำเร็จ + ข้อคงที่", async () => {
    const f = await laDep(); const lines = [bl(f.p, f.d, await cabs(f.d, ["D3"]))]; const qv = V(await qt(SC(), lines), "quote");
    const b = await lockDep(f.d);
    let p: Promise<HB> | null = null;
    try { p = holdB(SC(), lines, { q: qv }); await mustWait(b, 1); } finally { await release(b); }
    okR((await (p as Promise<HB>)).r, "holdTrips หลังปล่อย"); await binv(f.d, "PC-4");
  });
  await st("PC-5", "ตัวตรวจข้อคงที่กัด (ตัวกลายพันธุ์): held +1 ตรงฐาน ⇒ invOf รายงาน I-1/I-5 · คืนค่าแล้วสะอาด", async () => {
    const f = await laDep(); eq(await invOf(f.d), [], "ก่อน");
    await pool.query(`UPDATE "TripDeparture" SET held = held + 1 WHERE id = $1`, [f.d]);
    const bad = await invOf(f.d); await pool.query(`UPDATE "TripDeparture" SET held = held - 1 WHERE id = $1`, [f.d]);
    ok(bad.some((x) => x.startsWith("I-1")) && bad.some((x) => x.startsWith("I-5")), `ไม่กัด ${fmt(bad)}`); eq(await invOf(f.d), [], "หลังคืนค่า");
  });
  await st("PC-6", "berthChannelOpen บนฐาน: STAFF+COUNTER true · PUBLIC+WEB false (ก่อนสร้าง) หรือ (หลังสร้าง) true เฉพาะ WHOLE — ฟังก์ชันบริสุทธิ์ไม่ throw", () => {
    const f = BER?.berthChannelOpen as AnyFn;
    eq([f("STAFF", "COUNTER", "WHOLE"), f("STAFF", "COUNTER", "BERTH")], [true, true], "STAFF+COUNTER");
    if (!BUILT) eq(f("PUBLIC", "WEB", "WHOLE"), false, "ฐาน: PUBLIC ปิด");
  });
  groupLine("PC");

  // ═══════════════ C ช่องทาง ═══════════════
  section("C", "ช่องทาง PUBLIC+WEB เฉพาะเหมาเคบิน · ทางอื่นปิดทุกบิตเดิม (8 ด่าน · สองขั้น)");
  await st2("C-1", "berthChannelOpen ตาราง SN-1: PUBLIC+WEB WHOLE true · PUBLIC+WEB BERTH false · PUBLIC+LIFF/EMBED false · STAFF+POS false · AGENT+AGENT_PORTAL false · STAFF+COUNTER ทั้งสอง true", () => {
    const f = BER?.berthChannelOpen as AnyFn;
    const got = [["PUBLIC", "WEB", "WHOLE"], ["PUBLIC", "WEB", "BERTH"], ["PUBLIC", "LIFF", "WHOLE"], ["PUBLIC", "EMBED", "WHOLE"], ["STAFF", "POS", "WHOLE"], ["AGENT", "AGENT_PORTAL", "WHOLE"], ["STAFF", "COUNTER", "WHOLE"], ["STAFF", "COUNTER", "BERTH"], ["SYSTEM", "WEB", "WHOLE"]].map((a) => f(...a));
    eq(got, [true, false, false, false, false, false, true, true, false], "ตาราง");
  });
  await st2("C-2", `PUBLIC+WEB quoteTrips เหมา D1 2 ผู้ใหญ่ ⇒ ok · ยอด ${IMG03.payable} = ยอดของพนักงาน · งวดเท่ากัน · ไม่มีการเขียน`, async () => {
    const f = await laDep(); const lines = [bl(f.p, f.d, await cabs(f.d, ["D1"]))]; const s0 = await snap([f.d]);
    const pv = V(await qt(PUBC(), lines), "PUBLIC"); const sv = V(await qt(SC(), lines), "STAFF");
    eq([R(pv.totals).payable, pv.paymentSchedule ?? pv.dues], [R(sv.totals).payable, sv.paymentSchedule ?? sv.dues], "ยอด/งวด");
    eq(num(R(R(pv.totals).payable).satang), IMG03.payable, "ภาพ 03"); await sameSnap(s0, [f.d], "quote");
  });
  await st2("C-3", "PUBLIC+WEB holdTrips เหมา D1 ⇒ hold PAYMENT ACTIVE คีย์ 'pub:' · unitIds = เตียงหลัก D1 ทั้งสอง · เตียง HELD · held +2 · ข้อคงที่", async () => {
    const f = await laDep(); const h = await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))], "hold");
    const hs = await holdsOfBasket(h.v.basketId); eq(hs.length, 1, "hold 1 ตัว");
    const hr = await holdRow(String(hs[0]?.id));
    eq([hr.status, hr.purpose, sorted(strs(hr.unitIds)), num(hr.qtyPublic)], ["ACTIVE", "PAYMENT", sorted(await ids(f.d, ["D1"])), 2], "hold");
    ok(String((await q<Rec>(`SELECT "idempotencyKey" k FROM "TripHold" WHERE id = $1`, [hs[0]?.id]))[0]?.k).startsWith("pub:"), "คีย์ไม่ขึ้นต้น pub:");
    eq((await unitsOf(f.d)).filter((u) => u.cab === "D1").map((u) => u.status), ["HELD", "HELD"], "เตียง"); eq((await counters(f.d))[2], 2, "held"); await binv(f.d, "C-3");
  });
  await st2("C-4", "PUBLIC+WEB confirmTrips (PAY_NOW) ⇒ การจอง HOLD + publicToken · hold ผูกการจอง · เตียงยัง HELD · รับมัดจำ ⇒ เตียง D1 SOLD ผูกบรรทัด SEAT · sold +2 · ข้อคงที่ทั้งสองจังหวะ", async () => {
    const b = await pubBooking(["D1"]); eq([b.ref.status, typeof b.ref.publicToken], ["HOLD", "string"], "ผล");
    const hid = strs(b.h.v.holdIds)[0] ?? ""; eq([(await holdRow(hid)).bookingId, (await holdRow(hid)).status], [b.id, "ACTIVE"], "hold ผูกการจอง");
    eq((await unitsOf(b.d)).filter((u) => u.cab === "D1").map((u) => u.status), ["HELD", "HELD"], "เตียงก่อนจ่าย"); await binv(b.d, "C-4 ก่อนจ่าย");
    V(await tsoft("recordTripPayment", SC({ now: at(5 * MIN) }), { bookingId: b.id, amountSatang: IMG03.deposit, tender: "TRANSFER", idempotencyKey: `p${hex(6)}` }), "รับมัดจำ");
    const us = (await unitsOf(b.d)).filter((u) => u.cab === "D1"); eq(us.map((u) => u.status), ["SOLD", "SOLD"], "เตียงหลังจ่าย");
    const its = await q<Rec>(`SELECT DISTINCT i."bookingId", i.kind FROM "TripBookingItem" i WHERE i.id = ANY($1::text[])`, [us.map((u) => String(u.bookingItemId))]);
    eq(its.map((x) => [x.bookingId, x.kind]), [[b.id, "SEAT"]], "บรรทัด"); eq((await counters(b.d))[1], 2, "sold"); await binv(b.d, "C-4");
  });
  await st2("C-5", "PUBLIC ถือเคบินที่พนักงานถืออยู่ ⇒ BERTH_TAKEN ไม่มี details.status/unitIds (SN-7) · ไม่มีการเขียน · ข้อคงที่", async () => {
    const f = await laDep(); const c1 = await cabs(f.d, ["D1"]); okR((await holdB(SC(), [bl(f.p, f.d, c1)])).r, "STAFF ถือ");
    const lines = [bl(f.p, f.d, c1)]; const s0 = await snap([f.d]); const h = await pubHold(PUBC(), lines);
    const r = h.qr.ok === true ? h.r : h.qr; taken(r, "PUBLIC");
    const d = R(r.details); eq([d.status ?? null, d.unitIds ?? null], [null, null], "รายละเอียดรั่ว"); await sameSnap(s0, [f.d], "แพ้"); await binv(f.d, "C-5");
  });
  await st("C-6", "PUBLIC บรรทัด BERTH (unitIds เตียงหลัก S1 · T31 ANY) ⇒ SLOT_CLOSED BERTH_CHANNEL_CLOSED ทั้ง quote และ holdTrips(ใบเสนอของพนักงาน) · ไม่มีการเขียน", async () => {
    const f = await laDep(); await t31(f.d, "ANY"); const us = await ids(f.d, ["S1"]); const line = sl(f.p, f.d, us.slice(0, 1), { a: 1 }); const s0 = await snap([f.d]);
    closedCh(await qt(PUBC(), [line]), "quote");
    const sq = V(await qt(SC(), [line]), "quote STAFF");
    closedCh(await tsoft("holdTrips", PUBC(), { quote: { lines: [line] }, quoteId: sq.quoteId, quoteExpiresAt: sq.expiresAt, idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {}), "hold");
    await sameSnap(s0, [f.d], "C-6");
  });
  await st("C-7", "PUBLIC เหมา S1 ทุกเตียงแต่ส่งเป็น unitIds (รูป BERTH ครบห้อง) ⇒ ปิด (mode มาจากรูปบรรทัด ไม่ใช่การนับเตียง · M3)", async () => {
    const f = await laDep(); await t31(f.d, "ANY"); const us = await ids(f.d, ["S1"]);
    closedCh(await qt(PUBC(), [sl(f.p, f.d, us, { a: 2 })]), "quote");
  });
  await st("C-8", "PUBLIC เหมา F1 + เตียงเสริม F1/x (unitIds) ⇒ ปิด (M4 extraUnitIds ต้องว่าง) · ไม่มีการเขียน", async () => {
    const f = await laDep(); const s0 = await snap([f.d]);
    closedCh(await qt(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["F1"]), { a: 3 }, { unitIds: [await extraUnit(f.d, "F1")] })]), "quote"); await sameSnap(s0, [f.d], "C-8");
  });
  await st("C-9", "PUBLIC เหมา D1 + extraBerthPaxTypeId ⇒ ไม่ผ่าน (ปิด หรือ VALIDATION ของสคีมา) · ไม่มีการเขียน", async () => {
    const f = await laDep(); const s0 = await snap([f.d]);
    const r = await qt(PUBC(), [{ ...bl(f.p, f.d, await cabs(f.d, ["D1"])), extraBerthPaxTypeId: f.p.adult }]);
    ok(r.ok === false && ((r.code === "SLOT_CLOSED" && reasonOf(r) === "BERTH_CHANNEL_CLOSED") || r.code === "VALIDATION"), `ได้ ${fmt(r)}`); await sameSnap(s0, [f.d], "C-9");
  });
  await st("C-9b", "PUBLIC เหมา D1 + berthSex / confirmShare ⇒ ไม่ผ่าน (ปิด หรือ VALIDATION) · ไม่มีการเขียน", async () => {
    const f = await laDep(); const c1 = await cabs(f.d, ["D1"]); const s0 = await snap([f.d]); const us = await ids(f.d, ["D1"]);
    for (const extra of [{ berthSex: sexMap(us, "F") }, { confirmShare: true }]) {
      const r = await qt(PUBC(), [{ ...bl(f.p, f.d, c1), ...extra }]);
      ok(r.ok === false && ((r.code === "SLOT_CLOSED" && reasonOf(r) === "BERTH_CHANNEL_CLOSED") || r.code === "VALIDATION"), `${Object.keys(extra)[0]}: ได้ ${fmt(r)}`);
    }
    await sameSnap(s0, [f.d], "C-9b");
  });
  await st("C-10", "PUBLIC ช่อง LIFF เหมา D1 ⇒ ผลและจำนวน SQL เท่าฐาน (ปิด) · ไม่แตะ TripUnit/VesselCabin/VesselBerth", async () => {
    await warm(); const f = await laDep(); const line = bl(f.p, f.d, await cabs(f.d, ["D1"]));
    const { r, sql } = await sqlOf(() => qt(PUBC({ ch: "LIFF" }), [line])); closedCh(r, "LIFF"); eq(touchesBerth(sql), 0, "แตะตารางเตียง"); pinned("liffQuote", sql, r);
  });
  await st("C-11", "PUBLIC ช่อง EMBED เหมา D1 ⇒ ผลและจำนวน SQL เท่าฐาน (ปิด) · ไม่แตะตารางเตียง", async () => {
    await warm(); const f = await laDep(); const line = bl(f.p, f.d, await cabs(f.d, ["D1"]));
    const { r, sql } = await sqlOf(() => qt(PUBC({ ch: "EMBED" }), [line])); closedCh(r, "EMBED"); eq(touchesBerth(sql), 0, "แตะตารางเตียง"); pinned("embedQuote", sql, r);
  });
  await st("C-12", "STAFF ช่อง POS และ AGENT เหมา D1 ⇒ ผลและจำนวน SQL เท่าฐาน · ไม่แตะตารางเตียง (ขั้น 1 ก่อนตัวแก้เตียง · M2)", async () => {
    await warm(); const f = await laDep(); const line = bl(f.p, f.d, await cabs(f.d, ["D1"]));
    const a = await sqlOf(() => qt(SC({ ch: "POS" }), [line])); eq(touchesBerth(a.sql), 0, "POS แตะตารางเตียง"); pinned("posQuote", a.sql, a.r);
    const b = await sqlOf(() => qt(AGC(), [line])); eq(touchesBerth(b.sql), 0, "AGENT แตะตารางเตียง"); pinned("agentQuote", b.sql, b.r);
  });
  await st("C-13", "PUBLIC placeHold ตรงด้วย unitIds (เหมา D1 ครบห้อง) ⇒ SLOT_CLOSED BERTH_CHANNEL_CLOSED (holdShapeError · placeBerthHoldTx คงปิด) · ไม่มีการเขียน", async () => {
    const f = await laDep(); const s0 = await snap([f.d]); const us = await ids(f.d, ["D1"]);
    closedCh(await tsoft("placeHold", PUBC(), { departureId: f.d, qty: 2, unitIds: us, idempotencyKey: key(), capKey: `basket:${hex(16)}` }), "placeHold"); await sameSnap(s0, [f.d], "C-13");
  });
  await st2("C-14", "PUBLIC เหมา S1 (เคบิน sellPerBerth) ด้วย wholeCabinIds ⇒ ถือได้ (WHOLE) · ข้อคงที่", async () => {
    const f = await laDep(); const s1 = await cabs(f.d, ["S1"]); const h = await pubHoldOk(PUBC(), [bl(f.p, f.d, s1, { a: 2 })], "S1");
    eq(sorted(strs((await holdRow(String(strs(h.v.holdIds)[0]))).unitIds)), sorted(await ids(f.d, ["S1"])), "เตียง"); await binv(f.d, "C-14");
  });
  await st("C-15", "สินค้า LIVEABOARD ที่ยัง DRAFT ⇒ PUBLIC quote NOT_FOUND (ไม่ใช่ข้อมูลรั่ว) · ไม่มีการเขียน", async () => {
    const { v } = await lafx(); const p = await fixt("สินค้า DRAFT", () => mkProd(v)); const d = await fixt("รอบ", () => mkBerthDep(v, p, laDate())); const s0 = await snap([d]);
    const r = await qt(PUBC(), [bl(p, d, await cabs(d, ["D1"]))]); failR(r, "NOT_FOUND", "DRAFT"); await sameSnap(s0, [d], "C-15");
  });
  await st("C-16", "STAFF+COUNTER ทางเดิม: holdTrips เหมา D2 ⇒ ผลและจำนวน SQL เท่าฐาน (M2: ทางพนักงานไม่มีคำสั่งเพิ่ม)", async () => {
    await warm(); const f = await laDep(); const lines = [bl(f.p, f.d, await cabs(f.d, ["D2"]))]; const qv = V(await qt(SC(), lines), "quote");
    const { r, sql } = await sqlOf(() => holdB(SC(), lines, { q: qv })); pinned("staffWholeHold", sql, r.r); await binv(f.d, "C-16");
  });
  groupLine("C");

  // ═══════════════ L ลิงก์เอเจนซี่ (M5) ═══════════════
  section("L", "PUBLIC + attribution.linkId + บรรทัดเตียง ⇒ ปฏิเสธที่บริการ จน L1.12");
  await st2("L-1", "quoteTrips PUBLIC เหมา D1 + linkId (id ที่ไม่มีจริง) ⇒ VALIDATION BERTH_LINK_NOT_READY · ไม่มีการเขียน", async () => {
    const f = await laDep(); const s0 = await snap([f.d]);
    failR(await tsoft("quoteTrips", PUBC(), { lines: [bl(f.p, f.d, await cabs(f.d, ["D1"]))], attribution: { linkId: rid("lnk") } }, {}), "VALIDATION", "quote", "BERTH_LINK_NOT_READY"); await sameSnap(s0, [f.d], "L-1");
  });
  await st2("L-2", "holdTrips PUBLIC เหมา D1 + linkId (ใบเสนอไม่มีลิงก์) ⇒ VALIDATION BERTH_LINK_NOT_READY · ไม่มีตะกร้า/hold", async () => {
    const f = await laDep(); const lines = [bl(f.p, f.d, await cabs(f.d, ["D1"]))]; const qv = V(await qt(PUBC(), lines), "quote"); const s0 = await snap([f.d]);
    failR(await tsoft("holdTrips", PUBC(), { quote: { lines, attribution: { linkId: rid("lnk") } }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {}), "VALIDATION", "hold", "BERTH_LINK_NOT_READY");
    await sameSnap(s0, [f.d], "L-2");
  });
  await st2("L-3", "PUBLIC เหมา D1 + staffCode (ผู้ใช้ของร้าน) ⇒ quote ok (พนักงานขายไม่ถูกปิด)", async () => {
    const f = await laDep();
    okR(await tsoft("quoteTrips", PUBC(), { lines: [bl(f.p, f.d, await cabs(f.d, ["D1"]))], attribution: { staffCode: U.oa } }, {}), "staffCode");
  });
  await st("L-4", "ทางทัวร์ PUBLIC + linkId ที่ไม่มีจริง ⇒ ผลไม่ใช่ BERTH_LINK_NOT_READY (ด่านใหม่ไม่ลามทัวร์)", async () => {
    const t = await tourP(); const td = await mkSeatDep(t, laDate());
    const r = await tsoft("quoteTrips", PUBC(), { lines: [tline(t, td)], attribution: { linkId: rid("lnk") } }, {}); ok(reasonOf(r) !== "BERTH_LINK_NOT_READY", `ได้ ${fmt(r)}`);
  });
  groupLine("L");

  // ═══════════════ K เพดานถือรอชำระ X31 (B1) ═══════════════
  section("K", "เพดาน X31 บนทางตะกร้าบรรทัดเตียงของ PUBLIC (ค่าเริ่ม 50% ของ capacity 21 ⇒ 11)");
  await st2("K-1", "สามเครื่อง: S1–S4 (8 · ตะกร้าแรก) ผ่าน → D1 (8+2=10) ผ่าน → D2 (12 > 11) ⇒ HOLD_LIMIT PUBLIC_UNPAID_SHARE + retryAfterSec 1…900 · ไม่มีการเขียน · ข้อคงที่", async () => {
    const f = await laDep();
    await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["S1", "S2", "S3", "S4"]), { a: 8 })], "ตะกร้า 1");
    await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))], "ตะกร้า 2");
    const lines = [bl(f.p, f.d, await cabs(f.d, ["D2"]))]; const s0 = await snap([f.d]); const h = await pubHold(PUBC(), lines);
    okR(h.qr, "quote ตะกร้า 3"); failR(h.r, "HOLD_LIMIT", "ตะกร้า 3", "PUBLIC_UNPAID_SHARE");
    const ra = num(R(h.r.details).retryAfterSec); ok(Number.isInteger(ra) && ra >= 1 && ra <= 900, `retryAfterSec ${ra}`);
    await sameSnap(s0, [f.d], "K-1"); await binv(f.d, "K-1");
  });
  await st2("K-2", "ตะกร้าแรกของรอบถือเกินเพดานได้ (S1–S5 + D1 = 12 เตียง) · ตะกร้าถัดไปเล็กที่สุด (D2) ⇒ HOLD_LIMIT", async () => {
    const f = await laDep();
    await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["S1", "S2", "S3", "S4", "S5"]), { a: 10 })], "ตะกร้าแรก S");
    const h = await pubHold(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D2"]))]); failR(h.r, "HOLD_LIMIT", "ตะกร้าที่สอง", "PUBLIC_UNPAID_SHARE"); await binv(f.d, "K-2");
  });
  await st2("K-3", "hold ของพนักงานไม่นับ: STAFF ถือ D1–D4 + F1 (10) แล้ว PUBLIC S1 (ตะกร้าแรก) และ S2 (2+2) ผ่าน · ข้อคงที่", async () => {
    const f = await laDep(); okR((await holdB(SC(), [bl(f.p, f.d, await cabs(f.d, ["D1", "D2", "D3", "D4", "F1"]), { a: 10 })])).r, "STAFF");
    await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["S1"]))], "PUBLIC S1"); await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["S2"]))], "PUBLIC S2"); await binv(f.d, "K-3");
  });
  await st2("K-4", "prior ในตะกร้าเดียว: มี PUBLIC 8 (S1–S4) แล้วตะกร้าสองบรรทัด [D1][D2] รอบเดียวกัน ⇒ 8+2 ผ่านบรรทัดแรก · 8+2+2 > 11 ⇒ HOLD_LIMIT ทั้งตะกร้า (ไม่มี hold ค้าง)", async () => {
    const f = await laDep(); await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["S1", "S2", "S3", "S4"]), { a: 8 })], "ตะกร้า 1");
    const lines = [bl(f.p, f.d, await cabs(f.d, ["D1"])), bl(f.p, f.d, await cabs(f.d, ["D2"]))]; const s0 = await snap([f.d]);
    const h = await pubHold(PUBC(), lines); okR(h.qr, "quote สองบรรทัด"); failR(h.r, "HOLD_LIMIT", "สองบรรทัด", "PUBLIC_UNPAID_SHARE"); await sameSnap(s0, [f.d], "K-4"); await binv(f.d, "K-4");
  });
  await st2("K-5", "แบบเดียวกับ K-4 แต่บรรทัดเดียว [D1] ⇒ ผ่าน (ตัวควบคุมของ prior)", async () => {
    const f = await laDep(); await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["S1", "S2", "S3", "S4"]), { a: 8 })], "ตะกร้า 1");
    await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))], "บรรทัดเดียว"); await binv(f.d, "K-5");
  });
  await st2("K-6", "hold PUBLIC ที่หมดเวลาแล้ว (กวาดแล้ว) ไม่นับ: 8 (S1–S4) หมดเวลา → ตะกร้าใหม่ D1 + D2 แยกเครื่องผ่าน", async () => {
    const f = await laDep(); await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["S1", "S2", "S3", "S4"]), { a: 8 })], "ตะกร้า 1");
    const later = at(20 * MIN); sweepOk(await sweep(later), "กวาด");
    await pubHoldOk(PUBC({ now: later }), [bl(f.p, f.d, await cabs(f.d, ["D1"]))], "D1"); await pubHoldOk(PUBC({ now: later }), [bl(f.p, f.d, await cabs(f.d, ["D2"]))], "D2"); await binv(f.d, "K-6");
  });
  await st2("K-7", "กักทั้งลำจากหลายเครื่องพร้อมกัน: 10 ตะกร้า (D1–D4 F1 S1–S5 ละห้อง) ยิงพร้อมกันใต้ตัวขวาง 1a ⇒ held ≤ 11 · HOLD_LIMIT ≥ 1 · held = 2 × สำเร็จ · ไม่มี 40P01/THROW · ข้อคงที่", async () => {
    const f = await laDep(); const codes = ["D1", "D2", "D3", "D4", "F1", "S1", "S2", "S3", "S4", "S5"];
    const prep: { ctx: Rec; lines: Rec[]; qv: Rec }[] = [];
    for (const c of codes) { const ctx = PUBC(); const lines = [bl(f.p, f.d, await cabs(f.d, [c]))]; prep.push({ ctx, lines, qv: V(await qt(ctx, lines), `quote ${c}`) }); }
    const b = await lockDep(f.d); let ps: Promise<Rec>[] = [];
    try { ps = prep.map((x) => tsoft("holdTrips", x.ctx, { quote: { lines: x.lines }, quoteId: x.qv.quoteId, quoteExpiresAt: x.qv.expiresAt, idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {})); await mustWait(b, 3); } finally { await release(b); }
    const rs = await withTimeout(Promise.all(ps), 120_000, "10 ตะกร้า"); rs.forEach((r, i) => noDead(r, `K-7 ${codes[i]}`));
    ok(rs.every((r) => r.ok === true || (r.ok === false && r.code === "HOLD_LIMIT")), `ผลอื่น ${fmt(rs.filter((r) => r.ok !== true && r.code !== "HOLD_LIMIT"))}`);
    const n = rs.filter((r) => r.ok === true).length; const held = (await counters(f.d))[2];
    ok(held <= 11 && rs.some((r) => r.code === "HOLD_LIMIT") && held === 2 * n, `held ${held} · สำเร็จ ${n}`); await binv(f.d, "K-7");
  });
  groupLine("K");

  // ═══════════════ R ยืนยัน · หมดเวลา · REHOLD (B3) ═══════════════
  section("R", "PUBLIC ไม่มี REHOLD · หมดเวลา = HOLD_EXPIRED · เตียงคืนโดยตัวกวาด");
  await st("R-1", "PUBLIC confirmTrips + onExpired REHOLD ⇒ VALIDATION fields [onExpired] ก่อนอ่านตะกร้า (ทางเดิม booking.ts:934)", async () => {
    const f = await laDep(); const lines = [bl(f.p, f.d, await cabs(f.d, ["D1"]))]; const sq = V(await qt(SC(), lines), "quote STAFF (รูปคำขอ)"); const s0 = await snap([f.d]);
    const r = await tsoft("confirmTrips", PUBC(), { holdIds: [rid("h")], basketId: rid("b"), basketToken: bt(), quote: { lines }, quoteId: sq.quoteId, idempotencyKey: `bc_${hex(8)}`, booker: booker(), pay: { method: "PAY_NOW" }, onExpired: "REHOLD" }, {});
    await sameSnap(s0, [f.d], "R-1");
    failR(r, "VALIDATION", "REHOLD"); eq(strs(R(r.details).fields), ["onExpired"], "fields");
  });
  await st2("R-2", "PUBLIC ถือเหมา D1 → เลยเวลา + กวาด → confirmTrips ⇒ HOLD_EXPIRED · ไม่มีการจอง · เตียง FREE · ข้อคงที่", async () => {
    const f = await laDep(); const h = await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))], "ถือ");
    const later = at(20 * MIN); sweepOk(await sweep(later), "กวาด");
    failR(await pubConfirm(h, { now: later }), "HOLD_EXPIRED", "ยืนยันหลังหมด");
    eq([await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "basketId" = $1`, [String(h.v.basketId)]), (await unitsOf(f.d)).filter((u) => u.cab === "D1").map((u) => u.status)], [0, ["FREE", "FREE"]], "ไม่มีการจอง/เตียงว่าง");
    await binv(f.d, "R-2");
  });
  await st2("R-3", "หลัง R-2 ลูกค้าอีกเครื่องถือ D1 ได้ทันที · ยืนยันสำเร็จ · ข้อคงที่", async () => {
    const f = await laDep(); const h0 = await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))], "ถือแรก");
    void h0; const later = at(20 * MIN); sweepOk(await sweep(later), "กวาด");
    const h = await pubHoldOk(PUBC({ now: later }), [bl(f.p, f.d, await cabs(f.d, ["D1"]))], "ถือใหม่"); okR(await pubConfirm(h, { now: later }), "ยืนยัน"); await binv(f.d, "R-3");
  });
  await st2("R-4", "ยืนยันซ้ำคีย์เดิม (คำขอเดิมทุกช่อง) ⇒ ผลเดิม (การจองเดียว · hold ชุดเดียว)", async () => {
    const f = await laDep(); const h = await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))], "ถือ"); const k = `bc_${hex(8)}`; const bk0 = booker();
    const a = asArr(okR(await pubConfirm(h, { key: k, booker: bk0 }), "ครั้งแรก").value)[0] ?? {}; const b2 = asArr(okR(await pubConfirm(h, { key: k, booker: bk0 }), "ครั้งสอง").value)[0] ?? {};
    eq([b2.bookingId, await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "basketId" = $1`, [String(h.v.basketId)])], [a.bookingId, 1], "ผลซ้ำ"); await binv(f.d, "R-4");
  });
  groupLine("R");

  // ═══════════════ X ผู้รอล็อกจริง ═══════════════
  section("X", "แข่งกันจริง (ตัวขวางถือ 1a · ยืนยันผู้รอด้วย pg_stat_activity ก่อนปล่อย) · ข้อคงที่ทุกข้อ");
  await st2("X-1", "PUBLIC ∥ PUBLIC เคบินเดียว 50 คำขอ (คนละเครื่อง) ⇒ สำเร็จ 1 · ที่เหลือ BERTH_TAKEN (ไม่บอกสถานะ) หรือ HOLD_LIMIT · ไม่มี 40P01 · ข้อคงที่ (ข้อสอบข้ามใบ ก)", async () => {
    const f = await laDep(); const c1 = await cabs(f.d, ["D1"]); const prep: { ctx: Rec; qv: Rec }[] = [];
    for (let i = 0; i < 50; i++) { const ctx = PUBC(); prep.push({ ctx, qv: V(await qt(ctx, [bl(f.p, f.d, c1)]), "quote") }); }
    const b = await lockDep(f.d); let ps: Promise<Rec>[] = [];
    try { ps = prep.map((x) => tsoft("holdTrips", x.ctx, { quote: { lines: [bl(f.p, f.d, c1)] }, quoteId: x.qv.quoteId, quoteExpiresAt: x.qv.expiresAt, idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {})); await mustWait(b, 5); } finally { await release(b); }
    const rs = await withTimeout(Promise.all(ps), 180_000, "50 คำขอ"); rs.forEach((r, i) => noDead(r, `X-1 #${i}`));
    eq(rs.filter((r) => r.ok === true).length, 1, "สำเร็จ");
    ok(rs.filter((r) => r.ok !== true).every((r) => (r.code === "BERTH_TAKEN" && R(r.details).status === undefined) || r.code === "HOLD_LIMIT"), `ผลแพ้ ${fmt(rs.find((r) => r.ok !== true && r.code !== "BERTH_TAKEN" && r.code !== "HOLD_LIMIT"))}`);
    await binv(f.d, "X-1");
  });
  for (const order of ["PUBLIC ก่อน", "STAFF ก่อน"] as const) {
    await st2(`X-${order === "PUBLIC ก่อน" ? 2 : 3}`, `PUBLIC ∥ หน้าร้าน (STAFF placeHold เหมา D1) ใต้ตัวขวาง · ${order} ⇒ ได้หนึ่ง อีกฝ่าย BERTH_TAKEN · ข้อคงที่`, async () => {
      const f = await laDep(); const c1 = await cabs(f.d, ["D1"]); const ctx = PUBC(); const qv = V(await qt(ctx, [bl(f.p, f.d, c1)]), "quote"); const us = await ids(f.d, ["D1"]);
      const pub = () => tsoft("holdTrips", ctx, { quote: { lines: [bl(f.p, f.d, c1)] }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {});
      const stf = () => hold(SC(), f.d, us);
      const b = await lockDep(f.d); let pa: Promise<Rec> | null = null, pb: Promise<Rec> | null = null;
      try { if (order === "PUBLIC ก่อน") { pa = pub(); await mustWait(b, 1); pb = stf(); await mustWait(b, 2); } else { pb = stf(); await mustWait(b, 1); pa = pub(); await mustWait(b, 2); } } finally { await release(b); }
      const [ra, rb] = await Promise.all([pa as Promise<Rec>, pb as Promise<Rec>]); noDead(ra, "PUBLIC"); noDead(rb, "STAFF");
      eq([ra.ok, rb.ok].filter((x) => x === true).length, 1, `ผู้ชนะ ${fmt([resOf(ra), resOf(rb)])}`);
      for (const r of [ra, rb]) if (r.ok !== true) eq(r.code, "BERTH_TAKEN", "ผลแพ้");
      await binv(f.d, `X ${order}`);
    });
  }
  await st2("X-4", "PUBLIC ∥ รับเงินช้า (ฟื้นเคบิน D1 ของการจองหน้าร้านที่หมดเวลา) ใต้ตัวขวาง ⇒ ไม่มีทั้งคู่ได้เตียง · REVIVED + PUBLIC BERTH_TAKEN หรือ PUBLIC ได้ + REFUND SOLD_OUT · ไม่มี INTEGRITY · ข้อคงที่", async () => {
    const { v } = await lafx(); const lb = await lateBooking({ v, p: (await lafx()).p, d: await mkBerthDep(v, (await lafx()).p, laDate()) });
    const c1 = await cabs(lb.dep, ["D1"]); const ctx = PUBC({ now: LATE_AT }); const qv = V(await qt(ctx, [bl(lb.p, lb.dep, c1)]), "quote"); const inp = await lateIn(lb);
    const b = await lockDep(lb.dep); let pa: Promise<Rec> | null = null, pb: Promise<Rec> | null = null;
    try { pa = acceptRaw(inp); await mustWait(b, 1); pb = tsoft("holdTrips", ctx, { quote: { lines: [bl(lb.p, lb.dep, c1)] }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {}); await mustWait(b, 2); } finally { await release(b); }
    const [rl, rp] = await Promise.all([pa as Promise<Rec>, pb as Promise<Rec>]); noIntegrity([rl, rp], "X-4"); noDead(rl, "late"); noDead(rp, "PUBLIC");
    const lv = V(rl, "รับเงินช้า");
    if (lv.outcome === "REVIVED") taken(rp, "PUBLIC แพ้"); else { eq([lv.outcome, lv.reason], ["REFUND", "SOLD_OUT"], "รับเงินแพ้"); okR(rp, "PUBLIC ชนะ"); }
    await binv(lb.dep, "X-4");
  });
  await st2("X-5", "ยืนยัน PUBLIC ∥ ตัวกวาด ณ เวลาหมด (M7 · ไม่ย้ายลำดับล็อก) ⇒ ผลอย่างใดอย่างหนึ่ง (ยืนยัน ok แล้วตัวกวาดหมดอายุการจอง HOLD ที่ยังไม่จ่าย | HOLD_EXPIRED ไม่มีการจอง) · ทั้งสองทางเตียง FREE · ไม่มี THROW/ข้อผิดดิบ · ข้อคงที่", async () => {
    const f = await laDep(); const h = await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))], "ถือ");
    const exp = Date.parse(String(h.v.expiresAt));
    const b = await lockDep(f.d); let pc: Promise<Rec> | null = null, ps: Promise<Rec> | null = null;
    try { pc = pubConfirm(h, { now: new Date(exp - MIN) }); ps = sweep(new Date(exp + MIN)); await mustWait(b, 1); } finally { await release(b); }
    const [rc, rs] = await Promise.all([pc as Promise<Rec>, ps as Promise<Rec>]);
    ok(rc.ok !== "THROW" && rs.ok !== "THROW", `THROW ${fmt([rc, rs])}`); ok(!/violates|SQLSTATE|40P01|deadlock/i.test(JSON.stringify(rc)), `ข้อผิดดิบถึงผู้เรียก ${fmt(rc)}`);
    const st0 = (await unitsOf(f.d)).filter((u) => u.cab === "D1").map((u) => u.status);
    if (rc.ok === true) { const id = String((asArr(rc.value)[0] ?? {}).bookingId); eq((await bkRow(id)).status, "EXPIRED", "ยืนยันชนะแล้วถูกกวาด (ยังไม่จ่าย)"); }
    else { eq(rc.code, "HOLD_EXPIRED", "ยืนยันแพ้"); eq(await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "basketId" = $1`, [String(h.v.basketId)]), 0, "ไม่มีการจอง"); }
    eq(st0, ["FREE", "FREE"], "เตียงคืน"); eq(asArr(R(rs).failed).length, 0, "ตัวกวาดไม่ล้ม");
    await binv(f.d, "X-5");
  });
  await st2("X-6", "PUBLIC ∥ PUBLIC คนละเคบิน (D1 · D2) ใต้ตัวขวาง ⇒ สำเร็จทั้งคู่ (ไม่ชนเท็จ) · ข้อคงที่", async () => {
    const f = await laDep(); const prep: { ctx: Rec; lines: Rec[]; qv: Rec }[] = [];
    for (const c of ["D1", "D2"]) { const ctx = PUBC(); const lines = [bl(f.p, f.d, await cabs(f.d, [c]))]; prep.push({ ctx, lines, qv: V(await qt(ctx, lines), "quote") }); }
    const b = await lockDep(f.d); let ps: Promise<Rec>[] = [];
    try { ps = prep.map((x) => tsoft("holdTrips", x.ctx, { quote: { lines: x.lines }, quoteId: x.qv.quoteId, quoteExpiresAt: x.qv.expiresAt, idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {})); await mustWait(b, 2); } finally { await release(b); }
    const rs = await Promise.all(ps); eq(rs.map((r) => r.ok), [true, true], `ผล ${fmt(rs.map(resOf))}`); await binv(f.d, "X-6");
  });
  groupLine("X");

  // ═══════════════ M เงิน ═══════════════
  section("M", "เงิน: งวดตามภาพ 03 · ปัดเศษ · snapshot · รับเงินช้าหลายห้อง · AUTO_RELEASE · จ่ายเกิน/ซ้ำ");
  await st2("M-1", `การจองสาธารณะ D1: snapshot.paymentSchedule = DEPOSIT ${IMG03.deposit} (ตอนจอง) + BALANCE ${IMG03.balance} ครบ (เดินทาง − 60) 23:59 Asia/Bangkok · แถว TripPaymentDue ตรง`, async () => {
    const b = await pubBooking(["D1"]); const bk = await bkRow(b.id); const ps = asArr(R(bk.policySnapshot).paymentSchedule);
    eq(ps.map((x) => [x.kind, num(x.amountSatang)]), [["DEPOSIT", IMG03.deposit], ["BALANCE", IMG03.balance]], "งวด");
    const dep = await q<Rec>(`SELECT "localDate" FROM "TripDeparture" WHERE id = $1`, [b.d]); const ld = new Date(String(dep[0]?.localDate instanceof Date ? (dep[0]?.localDate as Date).toISOString() : dep[0]?.localDate)).getTime();
    const due = new Date(ld - 60 * 86_400_000); const exp = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate(), 16, 59)).toISOString();
    eq(new Date(String(ps[1]?.dueAt)).toISOString(), exp, "วันครบงวด 2");
    eq((await q<Rec>(`SELECT kind, "amountSatang" a FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [b.id])).map((x) => [x.kind, num(x.a)]), [["DEPOSIT", IMG03.deposit], ["BALANCE", IMG03.balance]], "แถวงวด");
  });
  await st2("M-2", "ปัดครึ่งขึ้นระดับสตางค์: ราคาเคบิน D ของรอบ = 3,290,001 สตางค์/คน (แถวราคาระดับรอบ) ⇒ มัดจำ = round_half_up(6,580,002 × 30%) = 1,974,001", async () => {
    const f = await laDep();
    await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: f.p.id, optionId: null, paxTypeId: null, cabinTypeId: f.v.types.D, seasonId: null, departureId: f.d, currency: "THB", amountMinor: 3_290_001, weekdayMask: null, priority: 0, updatedAt: nowD() });
    const qv = V(await qt(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))]), "quote");
    const ds = asArr(qv.paymentSchedule ?? qv.dues).map((x) => num(R(x.amount).satang || x.amountSatang)); eq(ds, [1_974_001, 6_580_002 + 2 * PARK - 1_974_001], "งวด");
  });
  await st2("M-3", "เดินทางภายใน 60 วัน (พ.ค.) ⇒ งวดเดียว BALANCE เต็มตอนจอง", async () => {
    const { v, p } = await lafx(); const d = await fixt("รอบ พ.ค.", () => mkBerthDep(v, p, nextDate()));
    const qv = V(await qt(PUBC(), [bl(p, d, await cabs(d, ["D1"]))]), "quote");
    eq(asArr(qv.paymentSchedule ?? qv.dues).map((x) => [x.kind, num(R(x.amount).satang || x.amountSatang)]), [["BALANCE", IMG03.payable]], "งวดเดียว");
  });
  await st2("M-4", "snapshot ไม่เปลี่ยนเมื่อร้านแก้ T13 (มัดจำ 50) + ราคาเคบินหลังยืนยัน (ข้อสอบข้ามใบ ข)", async () => {
    const b = await pubBooking(["D1"]); const s0 = JSON.stringify(R((await bkRow(b.id)).policySnapshot).paymentSchedule);
    await setS(tA, "oa", [{ key: "trips.pay.depositPct", scope: "PRODUCT", scopeId: b.p.id, value: 50 }]);
    await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: b.p.id, optionId: null, paxTypeId: null, cabinTypeId: b.v.types.D, seasonId: null, departureId: b.d, currency: "THB", amountMinor: 3_990_000, weekdayMask: null, priority: 0, updatedAt: nowD() });
    try { eq(JSON.stringify(R((await bkRow(b.id)).policySnapshot).paymentSchedule), s0, "snapshot"); }
    finally { await setS(tA, "oa", [{ key: "trips.pay.depositPct", scope: "PRODUCT", scopeId: b.p.id, value: 30 }]); }
  });
  await st2("M-5", "รับเงินช้าหลายห้อง (D1+D2) แต่ D2 ถูกพนักงานถือไปแล้ว ⇒ REFUND SOLD_OUT · ไม่ฟื้นบางส่วน · D1 คง FREE · RECEIVED 1 + คำขอคืน QUOTED · ข้อคงที่", async () => {
    const f = await laDep(); const h = await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D1", "D2"]), { a: 4 })], "ถือสองห้อง");
    const c = asArr(okR(await pubConfirm(h), "ยืนยัน").value)[0] ?? {}; const id = String(c.bookingId);
    sweepOk(await sweep(at(30 * MIN)), "กวาด"); eq((await bkRow(id)).status, "EXPIRED", "หมดเวลา");
    okR(await hold(SC({ now: at(40 * MIN) }), f.d, await ids(f.d, ["D2"])), "พนักงานถือ D2");
    const payable = num(R(R((await bkRow(id)).policySnapshot).totals).payableSatang); const inp = await lateIn({ id, payable });
    const val = V(await acceptRaw(inp), "รับเงินช้า"); eq([val.outcome, val.reason], ["REFUND", "SOLD_OUT"], "ผล");
    eq((await unitsOf(f.d)).filter((u) => u.cab === "D1").map((u) => u.status), ["FREE", "FREE"], "D1");
    eq((await moneyOf(id)).map((e) => e.kind), ["RECEIVED"], "เงิน"); eq((await refundsOf(id)).map((x) => x.status), ["QUOTED"], "คำขอคืน"); await binv(f.d, "M-5");
  });
  await st2("M-6", "งวด 2 เลยกำหนด + T17 AUTO_RELEASE (ไล่โค้ด money.ts:934 → refund.ts:373): จ่ายมัดจำ → runPaymentDue หลังวันครบ ⇒ งวด OVERDUE + คำขอคืน 1 · เตียง D1 ยัง SOLD · ข้อคงที่ → บันทึกโอนคืน ⇒ เตียง FREE · ข้อคงที่", async () => {
    const b = await pubBooking(["D1"]);
    V(await tsoft("recordTripPayment", SC({ now: at(5 * MIN) }), { bookingId: b.id, amountSatang: IMG03.deposit, tender: "TRANSFER", idempotencyKey: `p${hex(6)}`, reference: `L15 ${hex(4)}` }), "จ่ายมัดจำ");
    const due = (await q<Rec>(`SELECT "dueAt" FROM "TripPaymentDue" WHERE "bookingId" = $1 AND kind = 'BALANCE'`, [b.id]))[0]; const after = new Date(new Date(String(due?.dueAt instanceof Date ? (due?.dueAt as Date).toISOString() : due?.dueAt)).getTime() + HOUR);
    const jr = R(await trf("runPaymentDue")(after, { tenantIds: [tA] })); ok(asArr(jr.failed).length === 0, `งาน ${fmt(jr)}`);
    eq((await q<Rec>(`SELECT status FROM "TripPaymentDue" WHERE "bookingId" = $1 AND kind = 'BALANCE'`, [b.id]))[0]?.status, "OVERDUE", "งวด 2");
    const rq = await refundsOf(b.id); eq(rq.length, 1, `คำขอคืน ${fmt(rq)}`);
    eq((await unitsOf(b.d)).filter((u) => u.cab === "D1").map((u) => u.status), ["SOLD", "SOLD"], "ยังไม่ปล่อยเตียง"); await binv(b.d, "M-6 ก่อนโอนคืน");
    let r = rq[0] ?? {};
    if (r.status === "QUOTED") { V(await tsoft("decideTripRefund", SC({ now: after }), { requestId: r.id, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }), "อนุมัติ"); r = (await refundsOf(b.id))[0] ?? {}; }
    V(await tsoft("executeTripRefund", SC({ now: after }), { requestId: r.id, idempotencyKey: `x${hex(6)}` }), "บันทึกโอนคืน");
    eq((await unitsOf(b.d)).filter((u) => u.cab === "D1").map((u) => u.status), ["FREE", "FREE"], "เตียงคืนหลังโอนคืน"); await binv(b.d, "M-6 หลังโอนคืน");
  });
  await st2("M-7", "จ่ายเกิน/ซ้ำบนการจองสาธารณะ (ทางทัวร์เดิม): เกินยอดค้าง ⇒ VALIDATION OVERPAYMENT · เลขอ้างอิงซ้ำ ⇒ IDEMPOTENCY_CONFLICT REFERENCE_ALREADY_USED · ไม่มีแถวเงินเพิ่ม", async () => {
    const b = await pubBooking(["D1"]); const ref = `L15dup ${hex(4)}`;
    failR(await tsoft("recordTripPayment", SC(), { bookingId: b.id, amountSatang: IMG03.payable + 1, tender: "TRANSFER", idempotencyKey: `p${hex(6)}` }), "VALIDATION", "จ่ายเกิน", "OVERPAYMENT");
    V(await tsoft("recordTripPayment", SC(), { bookingId: b.id, amountSatang: IMG03.deposit, tender: "TRANSFER", idempotencyKey: `p${hex(6)}`, reference: ref }), "จ่ายมัดจำ");
    failR(await tsoft("recordTripPayment", SC(), { bookingId: b.id, amountSatang: 100, tender: "TRANSFER", idempotencyKey: `p${hex(6)}`, reference: ref }), "IDEMPOTENCY_CONFLICT", "อ้างอิงซ้ำ", "REFERENCE_ALREADY_USED");
    eq((await moneyOf(b.id)).length, 1, "แถวเงิน"); await binv(b.d, "M-7");
  });
  groupLine("M");

  // ═══════════════ T แยกร้าน (ข้อสอบข้ามใบ ง) ═══════════════
  section("T", "แยกร้าน");
  await st2("T-1", "PUBLIC ของร้าน B ใช้สินค้า/รอบของร้าน B แต่ wholeCabinIds ของร้าน A ⇒ NOT_FOUND · ไม่มีการเขียนทั้งสองร้าน", async () => {
    const fa = await laDep(); const vb = await fixt("เรือร้าน B", () => mkVes("LB", { t: tB, u: uB })); const pb = await fixt("สินค้าร้าน B", () => mkProd(vb, { status: "ACTIVE" })); const db = await fixt("รอบร้าน B", () => mkBerthDep(vb, pb, laDate()));
    const s0 = await snap([fa.d]); const r = await qt(PUBC({ tenant: tB, unit: uB }), [bl(pb, db, await cabs(fa.d, ["D1"]))]);
    failR(r, "NOT_FOUND", "ข้ามร้าน"); await sameSnap(s0, [fa.d], "ร้าน A"); eq(await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1`, [db]), 0, "ร้าน B");
  });
  await st2("T-2", "PUBLIC ของร้าน B ถือเคบินของรอบร้าน B ได้ · เคบินชื่อเดียวกันของร้าน A ไม่ถูกแตะ · ข้อคงที่ทั้งสองรอบ", async () => {
    const fa = await laDep(); const vb = await fixt("เรือร้าน B", () => mkVes("LB2", { t: tB, u: uB })); const pb = await fixt("สินค้าร้าน B", () => mkProd(vb, { status: "ACTIVE" })); const db = await fixt("รอบร้าน B", () => mkBerthDep(vb, pb, laDate()));
    const fp = await fpUnits(fa.d); await pubHoldOk(PUBC({ tenant: tB, unit: uB }), [bl(pb, db, await cabs(db, ["D1"]))], "ร้าน B");
    eq(await fpUnits(fa.d), fp, "ร้าน A"); await binv(fa.d, "A"); await binv(db, "B");
  });
  groupLine("T");

  // ═══════════════ N ทางเดิมเท่าเดิม ═══════════════
  section("N", "ทางทัวร์ PUBLIC: ผลและจำนวน SQL เท่าฐาน (OC-3)");
  await st("N-1", "quoteTrips PUBLIC ทัวร์ ⇒ ผลและจำนวน SQL เท่าฐาน · ไม่แตะตารางเตียง", async () => {
    await warm(); const t = await tourP(); const td = await mkSeatDep(t, laDate());
    const { r, sql } = await sqlOf(() => qt(PUBC(), [tline(t, td)])); eq(touchesBerth(sql), 0, "แตะตารางเตียง"); pinned("tourQuote", sql, r);
  });
  await st("N-2", "holdTrips PUBLIC ทัวร์ ⇒ ผลและจำนวน SQL เท่าฐาน · ไม่แตะตารางเตียง", async () => {
    await warm(); const t = await tourP(); const td = await mkSeatDep(t, laDate()); const ctx = PUBC(); const qv = V(await qt(ctx, [tline(t, td)]), "quote");
    const { r, sql } = await sqlOf(() => tsoft("holdTrips", ctx, { quote: { lines: [tline(t, td)] }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {}));
    eq(touchesBerth(sql), 0, "แตะตารางเตียง"); pinned("tourHold", sql, r);
  });
  await st("N-3", "เพดาน X31 ของทัวร์ยังทำงาน: รอบ 21 ที่ · ตะกร้าแรก 10 ผ่าน · ตะกร้าสอง 2 (12 > 11) ⇒ HOLD_LIMIT PUBLIC_UNPAID_SHARE", async () => {
    const t = await tourP(); const td = await mkSeatDep(t, laDate(), { capacity: 21 });
    await pubHoldOk(PUBC(), [tline(t, td, 10)], "ตะกร้าแรก"); const h = await pubHold(PUBC(), [tline(t, td, 2)]); failR(h.r, "HOLD_LIMIT", "ตะกร้าสอง", "PUBLIC_UNPAID_SHARE");
  });
  groupLine("N");

  // ═══════════════ Z รอบแก้ r1 (ORACLE-EDIT L1.5 a1a r1 · ผู้คุมอนุมัติ 19 ธ.ค. 2569 · ข้อพบผู้ตรวจโค้ดอิสระ) ═══════════════
  // ORACLE-EDIT L1.5 a1a r1: กลุ่มใหม่ (ก)–(ซ) · ผู้สร้างเขียนตามคำสั่งผู้คุม · ข้อเดิม 59 ข้อไม่แตะ
  section("Z", "รอบแก้ r1: สกุลเงิน · เข็มขัด holdBerthsForBasketInTx · X31 ก่อน 1c · BERTH ปิดก่อนตรวจ id · ลิงก์ตะกร้าผสม · แข่งกับแยกเตียง · เคบินปิดบางเตียง · insertHoldInTx");
  const polsOf = async (d: string): Promise<Rec> => { const r = R(await trf("loadCapacityPolicies")(SC(), { departureIds: [d] })); return R(okR(r, "loadCapacityPolicies").value); };
  const hbb = (ctx: Rec, input: Rec) => inTx((tx) => (CAP?.holdBerthsForBasketInTx as AnyFn)(tx, ctx, input) as Promise<unknown>);
  const FAKEQ = () => ({ quoteId: "0".repeat(64), quoteExpiresAt: at(15 * MIN).toISOString() });
  await st2("Z-1", "(ก) PUBLIC บนสินค้าเรือ USD และสินค้า THB ที่บรรทัดส่ง currency USD ⇒ CURRENCY_NOT_ALLOWED ทั้ง quote/hold · ไม่มีการเขียน · STAFF ไม่ได้เหตุนี้ (ผลเดิม)", async () => {
    // ร้านเปิด USD ให้สินค้าเรือ (trips.general.currencies ระดับสินค้า) ⇒ ทางเดิมของแกนไม่ปิด USD — ผล CURRENCY_NOT_ALLOWED ของ PUBLIC มาจากด่านใหม่เท่านั้น · STAFF ต้องไม่ได้เหตุนี้
    const { v } = await lafx();
    const pu = await fixt("สินค้าเรือ USD", async () => { const p = await mkProd(v, { status: "ACTIVE" }); await q(`UPDATE "TripProduct" SET currency = 'USD' WHERE id = $1`, [p.id]); return p; });
    const pt = await fixt("สินค้าเรือ THB", () => mkProd(v, { status: "ACTIVE" }));
    await fixt("เปิด USD ระดับสินค้า", () => setS(tA, "oa", [pu, pt].map((p) => ({ key: "trips.general.currencies", scope: "PRODUCT", scopeId: p.id, value: ["THB", "USD"] }))));
    const du = await fixt("รอบ USD", () => mkBerthDep(v, pu, laDate())); const dt = await fixt("รอบ THB", () => mkBerthDep(v, pt, laDate()));
    const cases: [string, Rec, string][] = [["สินค้า USD", bl(pu, du, await cabs(du, ["D1"])), du], ["บรรทัด currency USD", { ...bl(pt, dt, await cabs(dt, ["D1"])), currency: "USD" }, dt]];
    for (const [n, line, d] of cases) {
      const s0 = await snap([d]);
      failR(await qt(PUBC(), [line]), "CURRENCY_NOT_ALLOWED", `quote ${n}`);
      failR(await tsoft("holdTrips", PUBC(), { quote: { lines: [line] }, ...FAKEQ(), idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {}), "CURRENCY_NOT_ALLOWED", `hold ${n}`);
      await sameSnap(s0, [d], n);
      const rs = await qt(SC(), [line]); INFO.push(`Z-1 STAFF ${n}: ${fmt(resOf(rs))}`); ok(rs.code !== "CURRENCY_NOT_ALLOWED", `STAFF ${n}: ${fmt(rs)}`);
    }
  });
  await st2("Z-2", "(ข) holdBerthsForBasketInTx ตรง PUBLIC+WEB WHOLE + เตียงเสริม F1/x · + berthSex ⇒ BERTH_CHANNEL_CLOSED · ไม่มีการเขียน · ตัวควบคุม PUBLIC WHOLE D1 ตรง ⇒ ok (rollback) · ข้อคงที่", async () => {
    const f = await laDep(); const pol = R((await polsOf(f.d)).departures)[f.d]; const s0 = await snap([f.d]);
    const f1 = [...(await ids(f.d, ["F1"])), await extraUnit(f.d, "F1")]; const d1 = await ids(f.d, ["D1"]);
    closedCh(await hbb(PUBC(), { departureId: f.d, unitIds: f1, holdId: rid("th"), mode: "WHOLE", policy: pol }), "เตียงเสริม");
    closedCh(await hbb(PUBC(), { departureId: f.d, unitIds: d1, holdId: rid("th"), mode: "WHOLE", policy: pol, berthSex: sexMap(d1, "F") }), "berthSex");
    await sameSnap(s0, [f.d], "Z-2");
    const r3 = await inTx(async (tx) => { const x = R(await (CAP?.holdBerthsForBasketInTx as AnyFn)(tx, PUBC(), { departureId: f.d, unitIds: d1, holdId: rid("th"), mode: "WHOLE", policy: pol })); throw Object.assign(new Error("qc-rollback"), { code: "QC_ROLLBACK", details: x }); });
    eq([r3.code, R(r3.details).ok], ["QC_ROLLBACK", true], `ตัวควบคุม ${fmt(r3)}`); await sameSnap(s0, [f.d], "Z-2 ตัวควบคุม"); await binv(f.d, "Z-2");
  });
  await st2("Z-3", "(ค) X31 ก่อน 1c: มี PUBLIC 8 (S1–S4) · พนักงานถือ D1 · ตะกร้า PUBLIC [D1+D2] (8+4 > 11) ⇒ HOLD_LIMIT PUBLIC_UNPAID_SHARE (ไม่ใช่ BERTH_TAKEN) · ไม่มีการเขียน · ข้อคงที่", async () => {
    const f = await laDep(); await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["S1", "S2", "S3", "S4"]), { a: 8 })], "ตะกร้า 1");
    okR(await hold(SC(), f.d, await ids(f.d, ["D1"])), "พนักงานถือ D1"); const s0 = await snap([f.d]);
    const h = await pubHold(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D1", "D2"]), { a: 4 })]); okR(h.qr, "quote");
    failR(h.r, "HOLD_LIMIT", "เคบินถูกถือ + เกินเพดาน", "PUBLIC_UNPAID_SHARE"); await sameSnap(s0, [f.d], "Z-3"); await binv(f.d, "Z-3");
  });
  await st2("Z-4", "(ง) PUBLIC รูป BERTH: id ปลอม / id เตียงหลักของเคบินขายทั้งห้อง (D1) / id ถูกต้อง (S1) ⇒ BERTH_CHANNEL_CLOSED เท่ากัน + จำนวน SQL เท่ากัน · ไม่แตะตารางเตียง", async () => {
    await warm(); const f = await laDep(); await t31(f.d, "ANY");
    const cand: [string, string][] = [["ปลอม", rid("tu")], ["ขายทั้งห้อง", (await ids(f.d, ["D1"]))[0] ?? ""], ["ถูกต้อง", (await ids(f.d, ["S1"]))[0] ?? ""]];
    await qt(PUBC(), [sl(f.p, f.d, [cand[2][1]])]);
    const out: unknown[] = [];
    for (const [n, id] of cand) { const { r, sql } = await sqlOf(() => qt(PUBC(), [sl(f.p, f.d, [id])])); closedCh(r, n); eq(touchesBerth(sql), 0, `${n}: แตะตารางเตียง`); out.push(sql.length); }
    INFO.push(`Z-4 sql ${fmt(out)}`); eq(new Set(out).size, 1, `จำนวน SQL ${fmt(out)}`);
  });
  await st2("Z-5", "(จ) ตะกร้าผสม [ทัวร์ + เตียง] + linkId ที่ใช้ได้ (ตัวควบคุม: ทัวร์อย่างเดียวได้ชั้นเอเจนซี่) ⇒ quote/hold BERTH_LINK_NOT_READY ทั้งคำขอ · ไม่มีตะกร้า/hold/แถวคอมฯ", async () => {
    const t = await tourP(); const td = await mkSeatDep(t, laDate()); const f = await laDep();
    const linkId = await fixt("ลิงก์เอเจนซี่ที่ใช้ได้", async () => {
      const AGM = await tryImport("@/lib/modules/agency"); const ag = AGM.mod; if (!ag) throw new Error(`import agency: ${AGM.err}`);
      await (ag.installAgencyPricingPort as AnyFn)();
      const tr = R(await (ag.ensureAgentTiers as AnyFn)({ tenantId: tA, actorUserId: U.oa })); if (tr.ok !== true) throw new Error(`ensureAgentTiers ${fmt(tr)}`);
      const tier = String(asArr(tr.tiers).find((x) => x.code === "B")?.id ?? asArr(tr.tiers)[0]?.id ?? "");
      const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; const idn = rid("idn"); const acc = rid("acc");
      await insertRow(pool, "AgentIdentity", { id: idn, displayName: `${IDN_MARK} Z5 ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: nowD() });
      await insertRow(pool, "AgentAccount", { id: acc, tenantId: tA, identityId: idn, kind: "AGENT", code: `QZ5${hex(2)}`.toUpperCase(), status: "ACTIVE", tierId: tier || null, partyId: rid("party"), unitIds: [uA], legalName: `${IDN_MARK} บจก. Z5`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: nowD(), updatedAt: nowD() });
      await insertRow(pool, "AgentBalance", { agentAccountId: acc, tenantId: tA, updatedAt: nowD() });
      const lr = R(await (ag.createAgentLink as AnyFn)({ tenantId: tA, actorUserId: U.oa }, { agentAccountId: acc, showBrand: true, idempotencyKey: key() }));
      const id = String(R(lr.link).id ?? ""); if (lr.ok !== true || !id) throw new Error(`createAgentLink ${fmt(lr)}`);
      const ctl = R(await tsoft("quoteTrips", PUBC(), { lines: [tline(t, td)], attribution: { linkId: id } }, {}));
      if (ctl.ok !== true || !R(ctl.value).agent) throw new Error(`ตัวควบคุม: ทัวร์ + ลิงก์ไม่ได้ชั้นเอเจนซี่ ${fmt(ctl)}`);
      return id;
    });
    const lines = [tline(t, td), bl(f.p, f.d, await cabs(f.d, ["D1"]))]; const s0 = await snap([f.d]);
    const comm0 = await n1(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "tenantId" = $1`, [tA]);
    failR(await tsoft("quoteTrips", PUBC(), { lines, attribution: { linkId } }, {}), "VALIDATION", "quote ผสม", "BERTH_LINK_NOT_READY");
    failR(await tsoft("holdTrips", PUBC(), { quote: { lines, attribution: { linkId } }, ...FAKEQ(), idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {}), "VALIDATION", "hold ผสม", "BERTH_LINK_NOT_READY");
    await sameSnap(s0, [f.d], "Z-5"); eq(await n1(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "tenantId" = $1`, [tA]), comm0, "แถวคอมฯ");
  });
  for (const order of ["PUBLIC ก่อน", "STAFF ก่อน"] as const) {
    await st2(`Z-${order === "PUBLIC ก่อน" ? 6 : 7}`, `(ฉ) PUBLIC เหมา S1 ∥ STAFF แยกเตียง S1 (ANY) ใต้ตัวขวาง · ${order} ⇒ ผู้ชนะหนึ่ง · ฝ่ายแพ้ BERTH_TAKEN (PUBLIC แพ้ไม่มี details) · ข้อคงที่`, async () => {
      const f = await laDep(); await t31(f.d, "ANY"); const c1 = await cabs(f.d, ["S1"]); const ctx = PUBC(); const qv = V(await qt(ctx, [bl(f.p, f.d, c1)]), "quote"); const one = (await ids(f.d, ["S1"])).slice(0, 1);
      const pub = () => tsoft("holdTrips", ctx, { quote: { lines: [bl(f.p, f.d, c1)] }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {});
      const stf = () => holdS(f.d, one);
      const b = await lockDep(f.d); let pa: Promise<Rec> | null = null, pb: Promise<Rec> | null = null;
      try { if (order === "PUBLIC ก่อน") { pa = pub(); await mustWait(b, 1); pb = stf(); await mustWait(b, 2); } else { pb = stf(); await mustWait(b, 1); pa = pub(); await mustWait(b, 2); } } finally { await release(b); }
      const [ra, rb] = await Promise.all([pa as Promise<Rec>, pb as Promise<Rec>]); noDead(ra, "PUBLIC"); noDead(rb, "STAFF");
      eq([ra.ok, rb.ok].filter((x) => x === true).length, 1, `ผู้ชนะ ${fmt([resOf(ra), resOf(rb)])}`);
      if (ra.ok !== true) { taken(ra, "PUBLIC แพ้"); eq([R(ra.details).status ?? null, R(ra.details).unitIds ?? null], [null, null], "PUBLIC แพ้: รายละเอียดรั่ว"); }
      if (rb.ok !== true) taken(rb, "STAFF แพ้");
      await binv(f.d, `Z ${order}`);
    });
  }
  await st2("Z-8", "(ช) เคบิน Z1 ที่ร้านปิด 1 เตียงหลัก: PUBLIC เหมา ⇒ BERTH_TAKEN ไม่มี details (quote · hold · holdBerthsForBasketInTx ตรง) · ไม่มีการเขียน · STAFF ยังเหมาได้ · ข้อคงที่", async () => {
    const vz = await fixt("เรือ Z1 ปิดเตียง", () => mkVes("LZ", { spec: [...SPEC08, cD("Z1", [["1", "SINGLE"], ["2", "SINGLE", false]])] }));
    const pz = await fixt("สินค้า LZ", () => mkProd(vz, { status: "ACTIVE" })); const d = await fixt("รอบ LZ", () => mkBerthDep(vz, pz, laDate()));
    const line = bl(pz, d, await cabs(d, ["Z1"]), { a: 1 }); const s0 = await snap([d]);
    const rq = await qt(PUBC(), [line]); taken(rq, "quote PUBLIC"); eq(rq.details ?? null, null, "quote: details");
    const rh = await tsoft("holdTrips", PUBC(), { quote: { lines: [line] }, ...FAKEQ(), idempotencyKey: `bh_${hex(8)}`, basketToken: bt() }, {}); taken(rh, "hold PUBLIC"); eq(rh.details ?? null, null, "hold: details");
    const z1 = (await unitsOf(d)).filter((u) => u.cab === "Z1" && u.kind !== "EXTRA" && u.bc === "1").map((u) => u.id);
    const pol = R((await polsOf(d)).departures)[d];
    const rc = await hbb(PUBC(), { departureId: d, unitIds: z1, holdId: rid("th"), mode: "WHOLE", policy: pol }); taken(rc, "core PUBLIC"); eq(rc.details ?? null, null, "core: details");
    await sameSnap(s0, [d], "Z-8"); okR((await holdB(SC(), [line])).r, "STAFF เหมา Z1"); await binv(d, "Z-8");
  });
  await st2("Z-9", "(ซ) insertHoldInTx PUBLIC unitIds ไม่ตรง pre (D1 กับ pre D2) · ไม่มี pre ⇒ BERTH_CHANNEL_CLOSED · ไม่มีการเขียน", async () => {
    const f = await laDep(); const pols = await polsOf(f.d); const d1 = await ids(f.d, ["D1"]), d2 = await ids(f.d, ["D2"]); const s0 = await snap([f.d]);
    const inp = () => ({ departureId: f.d, qty: 2, unitIds: d1, idempotencyKey: key(), purpose: "PAYMENT", capKey: `basket:${hex(16)}` });
    closedCh(await inTx((tx) => (CAP?.insertHoldInTx as AnyFn)(tx, PUBC(), inp(), pols, { holdId: rid("th"), unitIds: d2 }) as Promise<unknown>), "pre ไม่ตรง");
    closedCh(await inTx((tx) => (CAP?.insertHoldInTx as AnyFn)(tx, PUBC(), inp(), pols) as Promise<unknown>), "ไม่มี pre");
    await sameSnap(s0, [f.d], "Z-9");
  });
  groupLine("Z");

  // ═══════════════ E ปิดท้าย ═══════════════
  section("E", "ปิดท้าย: เครือข่าย · 40P01 · ผลไม่รั่ว · ลบร้านชั่วคราว");
  await st("E-1", "[net] ไม่มีการยิงเครือข่ายออก · ไม่มี 40P01 ในกลุ่ม X/K", () => { eq([NET, DEAD], [[], []], "กับดัก/40P01"); });
  await st("E-2", "ผลของบริการที่ชุดนี้เรียกไม่มีข้อความดิบของฐาน/ชื่อ constraint/tenantId", () => {
    const pats = [new RegExp(`${tA}|${tB}`), /violates|duplicate key|SQLSTATE|relation "/i, /[A-Za-z]_(key|fkey|check|pkey)\b/];
    const bad: string[] = []; for (const [n, r] of ALL) { const s = JSON.stringify(r); for (const re of pats) if (re.test(s)) { bad.push(`${n}:${re.source.slice(0, 16)}`); break; } }
    eq([...new Set(bad)].slice(0, 6), [], "รั่ว");
  });
  await st("E-3", "[db] ลบร้านชั่วคราว (ทางหนี GUC) ⇒ ไม่เหลือร้าน/Vessel*/TripUnit/TripDeparture/ผู้ใช้ของชุด", async () => {
    const tids = [...tenantIds]; await cleanupTenants(tids); await cleanupGlobal();
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    if (DBOK) for (const t of ["Vessel", "VesselBerth", "TripUnit", "TripDeparture", "TripHold", "TripBooking"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]), 0, `${t} ค้าง`);
    eq(await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), 0, "ผู้ใช้ค้าง");
    tenantIds.length = 0;
  });
  groupLine("E");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { if (tenantIds.length) await cleanupTenants(tenantIds); await cleanupGlobal(); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await qcPrisma.$disconnect().catch(() => undefined);
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+b?$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (PREPASS.length) INFO.push(`PREPASS (st2 ที่ผลบนฐานตรงแล้ว · นับเป็น NOTBUILT จนมี berthChannelOpen 3 อาร์กิวเมนต์): ${PREPASS.join(" ")}`);
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.5 a1a · ช่องลูกค้าออนไลน์ขายเหมาเคบิน + เพดาน X31 =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
