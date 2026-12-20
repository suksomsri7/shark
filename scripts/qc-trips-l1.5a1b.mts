// QC — TRIPS L1.5 รอบ a1b · ชั้น platform ของหน้าจองลูกค้าเรือ (platform/trips-book*.ts · trips-public*.ts · trips-self*.ts · public-booking.ts ตัวหาเรือ · agency ตัวกรองชนิดสินค้า) — ระดับเต็ม
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด · 19 ธ.ค. 2569 · ฐาน wip/trips-l1.5a1b = session/trips @aba65d763) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.5-current.md (ใบสรุป a1b · ชนะที่ขัด) + L1.5.md ร่าง 2 §2.4 M6 · §2.5 · §5 · มติ B2/B3/M6 · OQ278 (Q4 Q6 Q7 Q8) · หนี้ a1a (wo-notes/trips-L1.5a1a.md) · สัญญาที่ตรึง = ledger/wo-notes/trips-L1.5a1b-oracle.md
// กลุ่ม: PC ตัวควบคุม · V ตัวหาสินค้าเรือ · S หน้าทัวร์ไม่เห็นเรือ (golden) · F ฟอร์มเคบิน/ref · H ยืนยัน/QR · E หมดเวลา/ถือใหม่ · Q ยกเลิกเอง (Q6) · A ?a= ?s= (Q7) · G เอเจนซี่ (M6) · K ถัง/เพดาน/พร้อมกัน · N ทางทัวร์เท่าเดิม · D ข้อมูล/id ภายใน · I ข้อคงที่ · Z ปิดท้าย
// 🔴 ฟิกซ์เจอร์: สินค้า LIVEABOARD ผูกเรือ ตั้ง ACTIVE ตรงฐานของร้านชั่วคราว (ด่านเผยแพร่ products.ts:736–737 ถอดใน a1c) · ผังภาพ 08 · ราคาเคบิน D ฿32,900 S ฿27,900 /คน · อุทยาน ฿1,800/คน เก็บแทน · มัดจำ 30% TRIP_ONLY · ส่วนที่เหลือ 60 วัน (ภาพ 03: 69,400 / 19,740 / 49,660)
//    ร้านเปิดจองหน้าเว็บ (trips.public.bookingEnabled = true) · เวลาถือ 15 นาที · PaymentProfile (QR) · ทางเข้าคือฟังก์ชัน platform จริง (ไม่มีเซิร์ฟเวอร์ · ไม่ build)
// 🔴 ข้อคงที่ I-1…I-6 ด้วย binv() ตัวเดียว (ร่วมกับ l1.4a1a…a3 · l1.5a1a) ท้ายทุกข้อที่เขียนรอบเตียง + I-1 ท้ายชุด
// 🔴 "ยังไม่สร้าง" (NOTBUILT): ข้อ st2 ทั้งหมดจนกว่า modules/trips/public-booking.ts ส่งออก findPublicLiveaboard (SN-1) · ข้อ st2 ที่ผลบนฐานตรงอยู่แล้วก็ยังเป็น NOTBUILT (PREPASS)
//    ฟิกซ์เจอร์ล้ม = FAIL เสมอ (FixFail) · PC + S + N + ข้อ st อื่น (ทางเดิมที่ต้องคงเดิม) ต้องเขียวตั้งแต่รอบ 0
// 🔴 ไม่แตะ seed ร่วม · ร้าน/เรือชั่วคราว slug `trips-l15a1b-*` ลบใน finally + กวาดค้างตอนเริ่ม · ถัง ChatRateBucket ของร้าน/หน่วย/กุญแจเครื่องที่ใช้ลบใน finally · ไม่ยิงเครือข่ายออก
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.5a1b.mts
//
// ═══════════════ สัญญาที่ข้อสอบอ่าน (SN-n · รายละเอียดใน wo-notes/trips-L1.5a1b-oracle.md) ═══════════════
// SN-1 modules/trips/public-booking.ts ส่งออก findPublicLiveaboard(ref {tenantId, unitIds}, productSlug) = ตัวบอก "สร้างแล้ว" · มองเห็น = status ACTIVE + productType LIVEABOARD + vesselId ไม่ว่าง + currency THB
//      + หน่วยของร้าน + มีรอบ (TripDeparture) ที่ deckPlanVersionId ไม่ว่างอย่างน้อย 1 · ไม่ใช่ ⇒ null · findPublicProduct ไม่ถูกขยาย (ทัวร์เท่านั้น)
// SN-2 ทางเข้าหน้าเรือ = ฟังก์ชันเดิมของ platform/trips-book.ts + input.kind = "liveaboard" (quoteBookSelection · startBookHold) · ไม่มี kind = ทางทัวร์เดิมทุกบิต
//      kind liveaboard ⇒ ตัวหาเรืออย่างเดียว (slug ทัวร์ ⇒ NOT_FOUND) · ไม่มี kind ⇒ bookVisibleProduct อย่างเดียว (slug เรือ ⇒ NOT_FOUND) · ไม่พบ = bookMiss เดิม ⇒ {ok:false, code:"NOT_FOUND"} รูปเดียว
//      loadBookCheckout · confirmBookHold · releaseBookHold · openBookReservation ไม่รับ kind (ตัดสินจากตะกร้า/การจอง)
// SN-3 ref เคบิน = bookPublicRef(SESSION_SECRET, tenantId, "cabin", `${departureId}:${VesselCabin.id}`) (12 ตัว a-z2-7 · ผูกร้าน + รอบ) · ฟอร์ม c = ref คั่น "," 1–10 ตัว ไม่ซ้ำ · คน = n.<CODE> เดิม
//      c ผิดรูป/ไม่ส่ง/ซ้ำ/เกิน 10 · ref ที่ไม่ใช่เคบินของรอบนี้ (ปลอม/รอบอื่น/ร้านอื่น) · ต่างประเภท ⇒ INVALID fields ["c"] (ผลเดียวกันทุกเหตุของ ref) ก่อนบริการ
//      คนทุกประเภท > 10 ⇒ INVALID ["pax"] · คนที่นับที่ (ไม่ใช่ทารก) ≠ Σ เตียงหลักของเคบินที่เลือก (Q4) ⇒ INVALID ["pax"] (ไม่มีจำนวนเตียง/คนในผล)
// SN-4 เคบินไม่ว่าง (ถือ/ขาย/ปิดบางเตียง) ⇒ รหัสใหม่ CABIN_TAKEN · คีย์ผล ⊆ {ok, code, shopSlug, back, lang} (ไม่บอกสถานะ/ผู้ถือ/เวลา)
// SN-5 ถือ = hold PAYMENT ACTIVE เดียวของตะกร้า WEB · unitIds = เตียงหลักทุกเตียงของเคบินที่เลือก · ยืนยัน PAY_NOW ⇒ การจอง HOLD · เตียง HELD จนรับเงิน · หน้าการจอง PAY + QR = มัดจำ (tripPaymentIntent)
// SN-6 BookRehold ของหน้าเรือ (rehold ของ HOLD_EXPIRED/PRICE_CHANGED · back ของ releaseBookHold/ถือไม่สำเร็จ) = { kind: "liveaboard", productSlug, query: { [lang], m, d, t, c, n.* } } ไม่มี a
//      ทัวร์ = { productSlug, query } เดิม (ไม่มี kind) · ลิงก์ถือใหม่ของการจองที่หมดเวลา (vm.expired.rehold.href) = /book/<ร้าน>/l/<slug>?…&c=…&n.*=… · ไม่ถือให้อัตโนมัติ
// SN-7 Q6: การจองของสินค้า productType LIVEABOARD ⇒ vm.manage {cancel null, block "CONTACT_SHOP"} · selfVerifyNonce null · verifyBookSelf ⇒ NOT_ALLOWED {block "CONTACT_SHOP"} ก่อนแตะเงิน · ทัวร์เดิม
// SN-8 Q7: ทางเรือตัด form.a / query.a ทิ้งเงียบก่อนบริการ (ไม่ผูกลิงก์ · ไม่มีส่วนลดเอเจนซี่ · sel ไม่มี ra) · ?s= ผูกพนักงานตามเดิม
// SN-9 X31 ทางเรือ ⇒ SLOT_BUSY · retryAfterSec ปัดขึ้นเป็นพหุคูณ 300 วิ ในช่วง [300, 3600] · ถังต่อรอบ/ถือ/อ่าน/nonce/seen/STALE_FORM/PRICE_CHANGED เดิมทั้งหมดใช้กับทางเรือ
// SN-10 M6: agentAvailability (+ InScope) ของสินค้า LIVEABOARD ⇒ ผลเดียวกับสินค้าที่ไม่มีจริง · loadAgentLinksVM.vm.products ไม่มีสินค้าเรือ · createAgentLink productId เรือ ⇒ ไม่สำเร็จ ไม่มีแถว · ทัวร์เดิม
// SN-11 ผลทางเรือทุกฟังก์ชัน: ไม่มี id ภายใน · ไม่มี extraId/ruleId/impacts/เพศ/nBeds/nPax ที่ใด · ผลไม่สำเร็จไม่มีคีย์ details/quote/status/unitIds ฯลฯ ที่ระดับบน
// SN-12 ทางทัวร์ของลูกค้า: quoteBookSelection · startBookHold · confirmBookHold · agentAvailability ทัวร์ = จำนวน SQL เท่าค่าที่วัดบนฐานรอบ 0 (TPINS · หลังอุ่น · ไม่นับ BEGIN/COMMIT/SET/SAVEPOINT)
//
// ═══════════════ OC-n (ใบไม่ชัด · ผู้เขียนข้อสอบเลือกทางที่ปลอดภัยกว่า) ═══════════════
// OC-1 ใบเขียน ref = bookPublicRef(…, "cabin", cabinId) — ตรึงเพิ่ม departureId ในข้อความ (ผูกรอบ · กันใช้ ref ข้ามรอบที่ใช้ผังเดียวกัน)
// OC-2 ใบเขียน "n=<pax>" — ตรึงใช้ n.<CODE> เดิม (parseBookSelection) เพราะลูกค้าเลือกเด็ก/ทารกได้
// OC-3 "รอบมีผัง" อยู่ในตัวหาสินค้า (ใบงานผู้คุม) ⇒ สินค้าเรือที่ไม่มีรอบมีผังเลย = NOT_FOUND · รอบไม่มีผังของสินค้าที่มองเห็น = ไม่อยู่ในรายการรอบ ⇒ SLOT_CLOSED (ทางเดิม :787)
// OC-4 เคบินปิดบางเตียง + คนเท่าเตียงหลักทั้งหมด ⇒ CABIN_TAKEN (ไม่ใช่ INVALID pax) — ลูกค้าไม่ควรรู้ว่าเตียงไหนปิด
// OC-5 retryAfterSec ช่วงกว้าง = พหุคูณ 300 (ใบไม่ระบุขนาด) · ทางทัวร์ไม่ตรึง (อาจปัดตามได้)
// OC-6 Q6 ชื่อ block = "CONTACT_SHOP" (ใบเขียน "ปิด ติดต่อร้าน") · quote/cancel ด้วย grant ปลอมตรึงแค่ "ไม่สำเร็จ + ไม่มีการเขียน"
// OC-7 openBookReservation/loadBookCheckout ของเรือตรึงเฉพาะยอด/สถานะ/QR — ก้อนเคบิน/งวด (cabins · schedule · dues) เป็น a2
//
// ═══════════════ ตัวกลายพันธุ์ที่ตั้งใจจับ (≥ 10) ═══════════════
// MU-1  findPublicLiveaboard ไม่กรอง status ⇒ V-2 · MU-2 ไม่กรอง currency ⇒ V-3 · MU-3 ไม่ตรวจรอบมีผัง ⇒ V-4 · MU-4 ไม่ตรวจ vesselId ⇒ V-5 · MU-5 ไม่ผูกร้าน/หน่วย ⇒ V-6
// MU-6  kind liveaboard ถอยไปหาทัวร์ ⇒ V-7 · ทางทัวร์ถอยไปหาเรือ ⇒ S-1
// MU-7  ref ไม่ผูกรอบ (ไม่มี departureId) ⇒ F-7 (+ ทุกข้อที่ใช้ ref) · MU-8 ไม่ตรวจประเภทเดียว (ส่งหลายบรรทัด/ปล่อยบริการตัดสิน) ⇒ F-4 F-13
// MU-9  ไม่ตรวจคนเท่าเตียงหลัก / ส่ง nBeds ⇒ F-6 · MU-10 BERTH_TAKEN → BUSY หรือพา details ⇒ F-9 F-10 K-3
// MU-11 ส่ง ?a= ต่อบริการ ⇒ A-1 · MU-12 retryAfterSec ดิบ ⇒ K-1 · MU-13 ลืมปิดยกเลิกเองบนเรือ ⇒ Q-1 Q-2
// MU-14 agentAvailability ไม่กรอง LIVEABOARD ⇒ G-1 · MU-15 links-vm/links.ts ไม่กรอง ⇒ G-3 G-4
// MU-16 rehold ไม่พา c/kind · href ยังเป็น /t/ ⇒ E-1 E-3 E-4 H-4 · MU-17 ทางทัวร์เพิ่มคำสั่ง (เรียกตัวหาเรือก่อน) ⇒ N-1 N-2 · MU-18 sel เก็บ id เคบิน ⇒ F-12 D-1
//
// ═══════════════ harness · ฟิกซ์เจอร์ (จาก qc-trips-l1.5a1a.mts · เปลี่ยนชื่อชุด/ร้าน · เปิดจองหน้าเว็บ · slug สินค้า) ═══════════════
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

const LABEL = "qc-trips-l1.5a1b";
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
const rid = (p: string) => `l15b1${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l15a1b-";
const EMAIL_PREFIX = "trips-l15a1b-";
const IDN_MARK = "QC-L15A1B";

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
    if (a && !BUILT) { PREPASS.push(id); record(id, name, "NOTBUILT", "ผลบนฐานตรงกับที่คาดแล้ว — นับเมื่อมีโค้ด a1b (public-booking.findPublicLiveaboard)"); return; }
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

const BUCKET_IDS: string[] = [];
const USED_CKS: string[] = [];
/** ถัง ChatRateBucket ของร้าน/หน่วยชั่วคราว (คีย์มี id) + ถังเดาของกุญแจเครื่องที่ใช้ (trips:book:none:<ck> · trips:token:none:<ck>) */
async function cleanupBuckets(idsX: string[], cks: string[]): Promise<void> {
  try {
    for (const t of idsX) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`%${t}%`]);
    if (cks.length) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [cks.flatMap((k) => [`trips:book:none:${k}`, `trips:token:none:${k}`])]);
  } catch (e) { console.log(`  ⚠️ ลบถัง: ${errMsg(e)}`); }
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
  // a1b "สร้างแล้ว" = public-booking.findPublicLiveaboard (SN-1) — ก่อนนั้นข้อ st2 = ยังไม่สร้าง
  BUILT = typeof PUBB?.findPublicLiveaboard === "function";
  console.log(`  ℹ️ สถานะ a1b: findPublicLiveaboard ${BUILT ? "มี ⇒ สร้างแล้ว" : "ไม่มี ⇒ ยังไม่สร้าง"} · berthChannelOpen ${typeof BER?.berthChannelOpen === "function" ? (BER?.berthChannelOpen as AnyFn).length : "-"} อาร์กิวเมนต์ · ตาราง ${DBOK ? "มี" : "ไม่มี"}`);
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
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.5a1b ${tag}`, updatedAt: nowD() });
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
    unitSet(u, "trips.public.bookingEnabled", true),
  ];
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.5a1b ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, status: "ACTIVE", updatedAt: nowD() }); tenantIds.push(id); }
    BUCKET_IDS.push(tA, tB, uA, uB);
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
  type Prod = { id: string; opt: string; t: string; u: string; adult: string; child: string; infant: string; park: string; slug: string };
  /** สินค้า LIVEABOARD (DRAFT · ผูกเรือ) + ตัวเลือก 3 คืน · ประเภทคน ADULT CHILD (นับที่) INFANT (ไม่นับ) · ราคากลาง ADULT ฿1,000 (บรรทัดทัวร์)
   *  ราคาเคบิน (L1.3 · paxTypeId null): S ฿27,900 · D ฿32,900 · E ไม่มีแถว (PRICE_MISSING) · INFANT ฿0 ทุกเคบิน · ค่าอุทยาน PER_PAX ฿1,800 เก็บแทน */
  const CABIN_PRICE: Record<string, number> = { S: 2_790_000, D: 3_290_000 };
  const mkProd = async (v: Ves | null, o: { status?: string; currency?: string; noVessel?: boolean } = {}): Promise<Prod> => {
    const slug = `l15b-${hex(5)}`;
    const t = v?.t ?? tA, u = v?.u ?? uA, id = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt"), infant = rid("pt"), park = rid("xp");
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug, productType: "LIVEABOARD", sourceKind: "OWN", status: o.status ?? "DRAFT", title: JSON.stringify({ th: "ทริปเรือทดสอบ L1.5b", en: "QC L1.5b" }), body: "{}", currency: o.currency ?? "THB", deepDive: false, crossBorder: false, vesselId: o.noVessel ? null : (v?.vessel ?? null), updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: 3, sortOrder: 1, active: true, updatedAt: nowD() });
    for (const [pid, code, cc, so] of [[adult, "ADULT", true, 0], [child, "CHILD", true, 1], [infant, "INFANT", false, 2]] as const)
      await insertRow(pool, "TripPaxType", { id: pid, tenantId: t, unitId: u, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: cc, active: true, sortOrder: so, updatedAt: nowD() });
    const price = (paxTypeId: string | null, cabinTypeId: string | null, amountMinor: number) => insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId, cabinTypeId, seasonId: null, departureId: null, currency: "THB", amountMinor, weekdayMask: null, priority: 0, updatedAt: nowD() });
    await price(adult, null, 100_000); await price(child, null, 80_000); await price(infant, null, 0);
    if (v) for (const [k, amt] of Object.entries(CABIN_PRICE)) { await price(null, v.types[k] ?? "", amt); await price(infant, v.types[k] ?? "", 0); }
    await insertRow(pool, "TripExtra", { id: park, tenantId: t, unitId: u, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 180_000, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, updatedAt: nowD() });
    return { id, opt, t, u, adult, child, infant, park, slug };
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
  const holdsOfBasket = async (basketId: unknown) => q<Rec>(`SELECT id, status, purpose, "unitIds", "qtyPublic", "expiresAt", "bookingId", "departureId", "idempotencyKey" FROM "TripHold" WHERE "basketId" = $1 ORDER BY id`, [String(basketId)]); // ORACLE-EDIT L1.5a1b F-1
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
  // ═══════════════ ตัวช่วยที่ยืมจาก l1.5a1a ═══════════════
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
  const tline = (p: Prod, dep: string, a = 2): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  const resOf = (r: Rec) => [r.ok, r.code ?? null, reasonOf(r) || null];

  // ═══════════════ ตัวช่วยของรอบ L1.5 a1b (platform) ═══════════════
  const BKI = existsSync(join(ROOT, "src/lib/platform/trips-book.ts")) ? await tryImport("@/lib/platform/trips-book") : { mod: null, err: "ไม่มี platform/trips-book.ts" };
  const TPI = await tryImport("@/lib/platform/trips-public"), TSI = await tryImport("@/lib/platform/trips-self");
  const AGSI = await tryImport("@/lib/modules/agency/agent-sell"), APTI = await tryImport("@/lib/modules/agency/agent-portal"), ALVI = await tryImport("@/lib/modules/agency/links-vm"), AGMI = await tryImport("@/lib/modules/agency");
  const BKM = BKI.mod, TPUB = TPI.mod, TSELF = TSI.mod;
  const TSCI = await tryImport("@/lib/platform/trips-self-core"); // ORACLE-EDIT L1.5a1b r1
  const SECRET = String(process.env.SESSION_SECRET ?? "");
  const sha256h = (s: string) => createHash("sha256").update(s).digest("hex");
  type PLog = { name: string; la: boolean; r: Rec };
  const PLAT: PLog[] = [];
  const CKS = USED_CKS;
  /** กุญแจเครื่องของหน้าสาธารณะ (รูป CLIENT_KEY_RE ของ trips-book.ts:137) — ใหม่ทุกครั้ง ⇒ ถังของแต่ละข้อไม่ปนกัน */
  const pck = () => { const k = `pc_${hex(20)}`; CKS.push(k); return k; };
  const pfn = (m: Rec | null, name: string, err: string): AnyFn => { const f = m?.[name]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${name} (${err.slice(0, 80)})`); return f as AnyFn; };
  const pcall = async (m: Rec | null, err: string, name: string, la: boolean, ...a: unknown[]): Promise<Rec> => {
    const f = pfn(m, name, err); let r: Rec;
    try { r = asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { r = { ok: "THROW", e: errMsg(e) }; }
    PLAT.push({ name, la, r }); return r;
  };
  const bk = (name: string, la: boolean, input: Rec, now: Date = NOW) => pcall(BKM, BKI.err, name, la, input, { now });
  const SA = `${SLUG}${STAMP}-a`, SB = `${SLUG}${STAMP}-b`;
  /** SN-3 ref เคบิน = bookPublicRef(กุญแจ, ร้าน, "cabin", `${departureId}:${VesselCabin.id}`) — ผูกร้าน + รอบ */
  const cabRef = (tenant: string, dep: string, cabinId: string): string => String(pfn(TPUB, "bookPublicRef", TPI.err)(SECRET, tenant, "cabin", `${dep}:${cabinId}`));
  const crefs = async (dep: string, codes: string[], tenant = tA) => (await cabs(dep, codes)).map((id) => cabRef(tenant, dep, id));
  const slotT = (tenant: string, dep: string): string => String(pfn(TPUB, "bookSlotToken", TPI.err)(tenant, dep));
  const nonceOf = (tenant: string, purpose: "hold" | "confirm", now: Date, ageMs = 60_000): string => {
    const r = pfn(BKM, "issueBookFormNonce", BKI.err)({ now: new Date(now.getTime() - ageMs), scope: { tenantId: tenant, purpose } });
    if (typeof r !== "string") throw new FixFail(`issueBookFormNonce: ${fmt(r)}`); return r;
  };
  const depDate = async (dep: string) => String((await q<{ d: string }>(`SELECT "localDate"::text AS d FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.d ?? "");
  const nq = (x: Pax): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const [k, n] of [["ADULT", x.a], ["CHILD", x.c], ["INFANT", x.i]] as const) if ((n ?? 0) > 0) out[`n.${k}`] = String(n);
    return out;
  };
  type LaReq = { slug: string; dep: string; refs?: string[]; c?: unknown; pax?: Pax; seen?: number; ck?: string; now?: Date; tenant?: string; shop?: string; extra?: Rec; kind?: boolean; noT?: boolean };
  const laFormOf = async (o: LaReq): Promise<Rec> => {
    const now = o.now ?? NOW; const tenant = o.tenant ?? tA;
    return { d: await depDate(o.dep), ...(o.noT ? {} : { t: slotT(tenant, o.dep) }), c: "c" in o ? o.c : (o.refs ?? []).join(","), ...nq(o.pax ?? { a: 2 }), nonce: nonceOf(tenant, "hold", now), seen: String(o.seen ?? IMG03.payable), ...(o.extra ?? {}) };
  };
  /** SN-2: startBookHold ของหน้าเรือ = input.kind "liveaboard" (ไม่มี kind = ทางทัวร์เดิม) */
  const laHoldF = (o: LaReq, form: Rec): Promise<Rec> => bk("startBookHold", o.kind !== false, { shop: o.shop ?? SA, productSlug: o.slug, ...(o.kind === false ? {} : { kind: "liveaboard" }), form, acceptLanguage: "th", clientKey: o.ck ?? pck() }, o.now ?? NOW);
  const laHold = async (o: LaReq): Promise<Rec> => laHoldF(o, await laFormOf(o));
  const laQuote = async (o: LaReq & { query?: Rec }): Promise<Rec> => bk("quoteBookSelection", o.kind !== false, {
    shop: o.shop ?? SA, productSlug: o.slug, ...(o.kind === false ? {} : { kind: "liveaboard" }),
    query: o.query ?? { d: await depDate(o.dep), t: slotT(o.tenant ?? tA, o.dep), ...(o.refs ? { c: o.refs.join(",") } : {}), ...nq(o.pax ?? { a: 2 }) }, acceptLanguage: "th", clientKey: o.ck ?? pck(),
  }, o.now ?? NOW);
  const PHONE = new Map<string, string>();
  const pConfirm = async (h: Rec, o: { now?: Date; tenant?: string; shop?: string; seen?: number; extra?: Rec; la?: boolean } = {}): Promise<Rec> => {
    const now = o.now ?? at(10_000); const ph = String(booker().phone);
    const r = await bk("confirmBookHold", o.la !== false, { shop: o.shop ?? SA, basketToken: h.basketToken, sel: h.sel, form: { name: `ผู้จอง L15b ${STAMP}`, phone: ph, email: "", accept: "on", nonce: nonceOf(o.tenant ?? tA, "confirm", now), seen: String(o.seen ?? IMG03.payable), ...(o.extra ?? {}) }, clientKey: pck() }, now);
    if (r.ok === true) PHONE.set(String(r.token), ph);
    return r;
  };
  const pCheckout = (h: Rec, now: Date, la = true) => bk("loadBookCheckout", la, { shop: SA, basketToken: h.basketToken, sel: h.sel, lang: "th", acceptLanguage: "th", clientKey: pck() }, now);
  const pRes = (token: unknown, now: Date, la = true) => bk("openBookReservation", la, { shop: SA, token, lang: "th", acceptLanguage: "th", clientKey: pck() }, now);
  const bkIdOf = async (token: unknown) => String((await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "publicTokenHash" = $1`, [sha256h(String(token))]))[0]?.id ?? "");
  const basketOf = async (token: unknown) => (await q<Rec>(`SELECT id, status, attribution FROM "SellBasket" WHERE "publicTokenHash" = $1`, [sha256h(String(token))]))[0] ?? null;
  const holdsOfTok = async (token: unknown) => { const b = await basketOf(token); return b ? holdsOfBasket(b.id) : []; };
  const selJson = (sel: unknown): string => { const m = /^v1\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]{22}$/.exec(String(sel)); return m ? Buffer.from(m[1] ?? "", "base64url").toString("utf8") : ""; };
  const fakeRef = () => Array.from(randomBytes(12)).map((b) => "abcdefghijklmnopqrstuvwxyz234567"[b % 32]).join("");
  const fieldsOf = (r: Rec) => (Array.isArray(r.fields) ? [...(r.fields as unknown[])].map(String).sort() : null);
  const invalid = (r: Rec, field: string, what: string) => { if (!(r.ok === false && r.code === "INVALID" && (fieldsOf(r) ?? []).includes(field))) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง INVALID[${field}]`); };
  const ERR = (r: Rec, code: string, what: string) => { if (!(r.ok === false && r.code === code)) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${code}`); };
  /** ผลรูป "ไม่พบ" ของสองฟังก์ชันหน้าสินค้า (เทียบกับ slug ที่ไม่มีจริง · ผลทั้งก้อน) */
  const nfShape = async (slug: string, o: { kind?: boolean; shop?: string } = {}): Promise<unknown[]> => {
    const sh = o.shop ?? SA; const kind = o.kind === false ? {} : { kind: "liveaboard" };
    const d = "2027-07-05";
    const a = await bk("quoteBookSelection", o.kind !== false, { shop: sh, productSlug: slug, ...kind, query: { d }, acceptLanguage: "th", clientKey: pck() });
    const b = await bk("startBookHold", o.kind !== false, { shop: sh, productSlug: slug, ...kind, form: { d, t: "aaaaaaaaaaaa", c: fakeRef(), "n.ADULT": "2", nonce: nonceOf(tA, "hold", NOW), seen: "1" }, acceptLanguage: "th", clientKey: pck() });
    return [a, b];
  };
  const NF = [{ ok: false, code: "NOT_FOUND" }, { ok: false, code: "NOT_FOUND" }];
  /** สินค้าเรือที่มองเห็นได้ + รอบเตียงใหม่ (LAP ของ h2 · ACTIVE · THB · ผูกเรือ) */
  const LA_DEPS: string[] = [];
  const la = async () => { const f = await laDep(); LA_DEPS.push(f.d); return { ...f, slug: f.p.slug }; };
  /** ยอดของบรรทัดเหมาเคบินจากบริการ (PUBLIC · ทางที่ a1a เปิด) = ค่า `seen` ที่หน้าแสดง */
  const svcSeen = async (p: Prod, dep: string, codes: string[], pax: Pax): Promise<number> => num(R(R(V(await qt(PUBC(), [bl(p, dep, await cabs(dep, codes), pax)]), "quoteTrips PUBLIC").totals).payable).satang);
  const okHold = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); eq(Object.keys(r).sort(), ["basketToken", "expiresAt", "lang", "ok", "sel", "shopSlug"], `${what}: คีย์ผลถือ`); return r; };
  const FAIL_KEYS = ["ok", "code", "reason", "retryAfterSec", "fields", "totalSatang", "heldTotalSatang", "rehold", "token", "shopSlug", "back", "lang", "holdLimited", "pending"];
  const failKeysOk = (r: Rec, what: string, allowed: readonly string[] = FAIL_KEYS) => { const bad = Object.keys(r).filter((k) => !allowed.includes(k)); eq(bad, [], `${what}: คีย์นอกสัญญา`); };
  /** BookRehold ของหน้าเรือ (SN-6): kind "liveaboard" · slug · d/m/t · c = ref ชุดเดิม · n.* เดิม · ไม่มี a */
  const laRehold = (rh: unknown, slug: string, dep: { d: string; t: string }, refs: string[], pax: Record<string, string>, what: string) => {
    const r = R(rh); const qy = R(r.query);
    eq([r.kind, r.productSlug, qy.d, qy.m, qy.t, "a" in qy], ["liveaboard", slug, dep.d, dep.d.slice(0, 7), dep.t, false], `${what}: kind/slug/d/m/t/a`);
    eq(sorted(String(qy.c ?? "").split(",").filter(Boolean)), sorted(refs), `${what}: c`);
    eq(Object.fromEntries(Object.entries(qy).filter(([k]) => k.startsWith("n."))), pax, `${what}: n.*`);
  };
  // ── ทัวร์ (ทางเดิม · ตัวควบคุม/golden) ──
  const mkTour = async (tag: string): Promise<Prod> => fixt(`สินค้าทัวร์ ${tag}`, async () => {
    const id = rid("prd"), opt = rid("opt"), adult = rid("pt"), slug = `l15bt-${tag}-${hex(4)}`;
    await insertRow(pool, "TripProduct", { id, tenantId: tA, unitId: uA, slug, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทัวร์ทดสอบ L1.5b ${tag}`, en: `QC tour ${tag}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: null, publishedAt: nowD(), updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: tA, unitId: uA, productId: id, name: JSON.stringify({ th: "รอบเช้า" }), durationMin: 480, nights: 0, sortOrder: 1, active: true, updatedAt: nowD() });
    await insertRow(pool, "TripPaxType", { id: adult, tenantId: tA, unitId: uA, productId: id, code: "ADULT", label: JSON.stringify({ th: "ผู้ใหญ่", en: "Adult" }), countsCapacity: true, active: true, sortOrder: 0, updatedAt: nowD() });
    await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: id, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 150_000, weekdayMask: null, priority: 0, updatedAt: nowD() });
    return { id, opt, t: tA, u: uA, adult, child: adult, infant: adult, park: "", slug };
  });
  let TOUR1: Prod | null = null;
  const tour1 = async () => (TOUR1 ??= await mkTour("t1"));
  const tourDep = async (t?: Prod) => { const p = t ?? (await tour1()); return { t: p, d: await fixt("รอบทัวร์", () => mkSeatDep(p, laDate())) }; };
  const tourQuote = async (t: Prod, d: string, o: { a?: number; extra?: Rec; now?: Date } = {}) =>
    bk("quoteBookSelection", false, { shop: SA, productSlug: t.slug, query: { d: await depDate(d), t: slotT(tA, d), "n.ADULT": String(o.a ?? 2), ...(o.extra ?? {}) }, acceptLanguage: "th", clientKey: pck() }, o.now ?? NOW);
  const tourSeen = async (t: Prod, d: string, o: { a?: number; extra?: Rec } = {}): Promise<number> => fixt("ยอดทัวร์ (quoteBookSelection)", async () => { const r = await tourQuote(t, d, o); const s = R(r.summary); if (r.ok !== true || !isInt(s.totalSatang)) throw new Error(fmt(r)); return Number(s.totalSatang); });
  const isInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);
  const tourFormOf = async (t: Prod, d: string, o: { a?: number; seen?: number; extra?: Rec; now?: Date } = {}): Promise<Rec> => ({ d: await depDate(d), t: slotT(tA, d), "n.ADULT": String(o.a ?? 2), nonce: nonceOf(tA, "hold", o.now ?? NOW), seen: String(o.seen ?? (await tourSeen(t, d, { a: o.a, extra: o.extra }))), ...(o.extra ?? {}) });
  const tourHoldF = (t: Prod, form: Rec, now: Date = NOW) => bk("startBookHold", false, { shop: SA, productSlug: t.slug, form, acceptLanguage: "th", clientKey: pck() }, now);
  // ── เอเจนซี่ ──
  type AgFx = { acc: string; agu: string; mem: string; code: string; linkId: string };
  let AG: AgFx | null = null;
  const agFx = async (): Promise<AgFx> => AG ?? (AG = await fixt("บัญชีเอเจนซี่ + ผู้ใช้ + ลิงก์ทั้งร้าน", async () => {
    const ag = AGMI.mod; if (!ag) throw new Error(`import agency: ${AGMI.err}`);
    await (ag.installAgencyPricingPort as AnyFn)();
    const tr = R(await (ag.ensureAgentTiers as AnyFn)({ tenantId: tA, actorUserId: U.oa })); if (tr.ok !== true) throw new Error(`ensureAgentTiers ${fmt(tr)}`);
    const tier = String(asArr(tr.tiers).find((x) => x.code === "B")?.id ?? asArr(tr.tiers)[0]?.id ?? "");
    const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; const idn = rid("idn"); const acc = rid("acc"); const agu = rid("agu"); const mem = rid("mem");
    await insertRow(pool, "AgentIdentity", { id: idn, displayName: `${IDN_MARK} G ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: nowD() });
    await insertRow(pool, "AgentAccount", { id: acc, tenantId: tA, identityId: idn, kind: "AGENT", code: `QG${hex(2)}`.toUpperCase(), status: "ACTIVE", tierId: tier || null, partyId: rid("party"), unitIds: [uA], legalName: `${IDN_MARK} บจก. G`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: nowD(), updatedAt: nowD() });
    await insertRow(pool, "AgentBalance", { agentAccountId: acc, tenantId: tA, updatedAt: nowD() });
    await insertRow(pool, "AgentUser", { id: agu, identityId: idn, displayName: `${IDN_MARK} G ผู้ใช้`, role: "OWNER", status: "ACTIVE", updatedAt: nowD() });
    await insertRow(pool, "AgentAccountMember", { id: mem, tenantId: tA, agentAccountId: acc, agentUserId: agu, role: "OWNER", active: true, addedByAgentUserId: agu, updatedAt: nowD() });
    const lr = R(await (ag.createAgentLink as AnyFn)({ tenantId: tA, actorUserId: U.oa }, { agentAccountId: acc, showBrand: true, idempotencyKey: key() }));
    const link = R(lr.link); if (lr.ok !== true || !link.id || !link.code) throw new Error(`createAgentLink ${fmt(lr)}`);
    return { acc, agu, mem, code: String(link.code), linkId: String(link.id) };
  }));
  const scopeOf = (g: AgFx): Rec => ({ agentUserId: g.agu, tenantId: tA, agentAccountId: g.acc, memberId: g.mem, role: "OWNER" });
  const agAvail = (g: AgFx, productId: string) => pcall(AGSI.mod, AGSI.err, "agentAvailability", false, { agentUserId: g.agu }, { productId, from: "2027-07-01", to: "2027-07-31" }, { now: NOW });
  /** ร้าน A มี PaymentProfile (QR) — ตั้งครั้งเดียว */
  let PP = false;
  const payProfile = async () => { if (PP) return; await fixt("PaymentProfile ร้าน A", () => insertRow(pool, "PaymentProfile", { id: rid("pp"), tenantId: tA, promptpayId: "0812345678", displayName: "ร้านทดสอบ L15b", updatedAt: nowD() })); PP = true; };
  /** การจองเรือผ่าน platform จริง (ถือ → ยืนยัน) — ใช้ในข้อที่ตัวถือ/ยืนยันไม่ใช่สิ่งที่ตรวจโดยตรง แต่ยังเป็นโค้ด a1b ⇒ ล้ม = AssertFail (NOTBUILT ก่อนสร้าง) */
  const laBooked = async (codes: string[] = ["D1"], pax: Pax = { a: 2 }) => {
    const f = await la(); const refs = await crefs(f.d, codes); const seen = codes.length === 1 && codes[0] === "D1" && pax.a === 2 && !pax.c && !pax.i ? IMG03.payable : await svcSeen(f.p, f.d, codes, pax);
    const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs, pax, seen }), "ถือ (ฟิกซ์เจอร์ของข้อ)");
    const c = await pConfirm(h, { seen }); okR(c, "ยืนยัน (ฟิกซ์เจอร์ของข้อ)");
    return { ...f, refs, h, token: String(c.token), id: await bkIdOf(c.token), seen };
  };
  const tourBooked = async () => {
    const { t, d } = await tourDep(); const seen = await tourSeen(t, d);
    return fixt("การจองทัวร์ผ่าน platform", async () => {
      const h = await tourHoldF(t, await tourFormOf(t, d, { seen })); if (h.ok !== true) throw new Error(`startBookHold ทัวร์ ${fmt(h)}`);
      const c = await pConfirm(h, { seen, la: false }); if (c.ok !== true) throw new Error(`confirmBookHold ทัวร์ ${fmt(c)}`);
      return { t, d, h, token: String(c.token), id: await bkIdOf(c.token), seen };
    });
  };
  /** ค่าตรึงจากฐาน session/trips @aba65d763 (SN-12 · วัดรอบ 0 สองครั้งตรงกัน) */
  const TPINS: Record<string, number> = { tourSelSql: 52, tourHoldSql: 86, tourConfirmSql: 88, tourAgentAvailSql: 20 };
  const tpinned = (k: string, n: number) => { INFO.push(`PIN ${k}: sql ${n}`); const p = TPINS[k] ?? -1; if (p < 0) throw new AssertFail(`ยังไม่ตรึงค่า ${k} (วัดได้ ${n})`); eq(n, p, `${k} เท่าฐาน`); };

  // ═══════════════ PC ตัวควบคุม (เขียวตั้งแต่รอบ 0) ═══════════════
  section("PC", "ตัวควบคุม: กุญแจ · ร้าน · ราคาภาพ 03 จากบริการ · ทางทัวร์สาธารณะครบเส้น · เอเจนซี่ · รหัสพนักงาน");
  await st("PC-1", "กุญแจ SESSION_SECRET ≥ 32 · bookPublicRef ตายตัว/ผูกร้าน (ref cabin ของรอบเดียวกันสองครั้งเท่ากัน · ต่างร้าน/ต่างรอบต่างกัน) · bookSlotToken 12 ตัว", async () => {
    ok(SECRET.length >= 32, "ไม่มี SESSION_SECRET (ข้อสอบเปิดหน้าสาธารณะไม่ได้)");
    const f = await la(); const [c1] = await cabs(f.d, ["D1"]);
    const r1 = cabRef(tA, f.d, c1 ?? ""), r2 = cabRef(tA, f.d, c1 ?? ""), r3 = cabRef(tB, f.d, c1 ?? ""), r4 = cabRef(tA, `${f.d}x`, c1 ?? "");
    ok(/^[a-z2-7]{12}$/.test(r1) && r1 === r2 && r1 !== r3 && r1 !== r4, `ref ${fmt([r1, r2, r3, r4])}`);
    ok(/^[a-z2-7]{12}$/.test(slotT(tA, f.d)), "slot token");
  });
  await st("PC-2", "ร้าน A/B แก้ได้ (resolveBookShop) · ปุ่มจองของสินค้าเรือ/ทัวร์ = OPEN (bookSaleState) · ค่าตั้งเวลาถือ 15 นาที", async () => {
    const f = await lafx(); const t = await tour1();
    for (const s of [SA, SB]) okR(R(await (pfn(TPUB, "resolveBookShop", TPI.err))(s)), `resolveBookShop ${s}`);
    for (const pid of [f.p.id, t.id]) eq(await pfn(TPUB, "bookSaleState", TPI.err)({ tenantId: tA, unitId: uA, productId: pid }, NOW), "OPEN", `bookSaleState ${pid.slice(-6)}`);
  });
  await st("PC-3", `บริการ (a1a): PUBLIC เหมา D1 ผู้ใหญ่ 2 = ${IMG03.payable} · S1 = 5,940,000 · ตะกร้าถือ/ยืนยันได้ (ฐานของข้อสอบนี้)`, async () => {
    const f = await la();
    eq(await svcSeen(f.p, f.d, ["D1"], { a: 2 }), IMG03.payable, "D1");
    eq(await svcSeen(f.p, f.d, ["S1"], { a: 2 }), 5_940_000, "S1");
    const b = await pubBooking(["D2"], { d: f.d }); ok(b.id, "ยืนยันไม่ได้"); await binv(f.d, "PC-3");
  });
  await st("PC-4", "ทางทัวร์สาธารณะครบเส้น (ตัวควบคุมของ harness): quoteBookSelection → startBookHold → loadBookCheckout → confirmBookHold → openBookReservation PAY", async () => {
    await payProfile(); const b = await tourBooked();
    const r = await pRes(b.token, at(MIN), false); okR(r, "openBookReservation ทัวร์"); eq(R(r.vm).state, "PAY", "สถานะหน้า");
  });
  await st("PC-5", "เอเจนซี่ (ตัวควบคุมของ G/A): agentAvailability ทัวร์ ok · ลิงก์ทั้งร้านผูกได้กับทัวร์ (resolveAgentLinkForBook)", async () => {
    const g = await agFx(); const t = await tour1(); await tourDep(t);
    okR(await agAvail(g, t.id), "agentAvailability ทัวร์");
    const r = await (AGMI.mod?.resolveAgentLinkForBook as AnyFn)({ tenantId: tA, code: g.code, productId: t.id, unitId: uA });
    ok(R(r).linkId === g.linkId, `ผูกลิงก์ไม่ได้ ${fmt(r)}`);
  });
  await st("PC-6", "รหัสพนักงาน ?s = bookPublicRef(…, \"staff\", userId) แก้เป็นเจ้าของร้านได้ (resolveBookStaff)", async () => {
    const s = String(pfn(TPUB, "bookPublicRef", TPI.err)(SECRET, tA, "staff", U.oa));
    eq(await pfn(TPUB, "resolveBookStaff", TPI.err)(tA, uA, s), U.oa, "resolveBookStaff");
  });
  groupLine("PC");

  // ═══════════════ V ตัวหาสินค้าเรือ (B2) ═══════════════
  section("V", "openProduct ทางเรือ: ACTIVE + LIVEABOARD + THB + ผูกเรือ + มีรอบมีผัง ⇒ เปิด · อื่น ⇒ NOT_FOUND รูปเดียว");
  await st2("V-1", "สินค้าเรือที่มองเห็น: quoteBookSelection (kind liveaboard) ok · startBookHold เหมา D1 ผู้ใหญ่ 2 ok (คีย์ผลถือตามสัญญา)", async () => {
    const f = await la();
    okR(await laQuote({ slug: f.slug, dep: f.d }), "quoteBookSelection เรือ (ไม่มี c)");
    okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }), "startBookHold เรือ");
    await binv(f.d, "V-1");
  });
  const variant = async (tag: string, o: { status?: string; currency?: string; noVessel?: boolean; seatOnly?: boolean; tenant?: "B" }) => fixt(`สินค้าเรือ ${tag}`, async () => {
    const v = o.tenant === "B" ? await mkVes("LB", { t: tB, u: uB }) : await lafx().then((x) => x.v);
    const p = await mkProd(v, { status: o.status ?? "ACTIVE", currency: o.currency, noVessel: o.noVessel });
    const d = o.seatOnly ? await mkSeatDep(p, laDate()) : await mkBerthDep(v, p, laDate());
    return { p, d };
  });
  for (const [id, tag, o] of [["V-2", "DRAFT", { status: "DRAFT" }], ["V-3", "USD", { currency: "USD" }], ["V-4", "ไม่มีรอบมีผัง", { seatOnly: true }], ["V-5", "LA ไม่ผูกเรือ", { noVessel: true }], ["V-6", "ของร้าน B (ขอที่ร้าน A)", { tenant: "B" as const }]] as const) {
    await st2(id, `${tag} ⇒ quoteBookSelection/startBookHold ทางเรือ = NOT_FOUND รูปเดียวกับ slug ที่ไม่มีจริง · ไม่มีตะกร้า/hold`, async () => {
      const x = await variant(tag, o); const s0 = await snap([]);
      eq(await nfShape(x.p.slug), NF, `${tag}`); eq(await nfShape(`nope-${hex(4)}`), NF, "slug ไม่มีจริง (ตัวเทียบ)");
      await sameSnap(s0, [], tag);
    });
  }
  await st2("V-7", "ทางเรือไม่เปิดทัวร์: slug ทัวร์ ACTIVE + kind liveaboard ⇒ NOT_FOUND รูปเดียว (ทางทัวร์ของ slug เดียวกัน = เปิด · ตัวควบคุม)", async () => {
    const { t, d } = await tourDep();
    eq(await nfShape(t.slug), NF, "ทัวร์บนทางเรือ");
    okR(await tourQuote(t, d), "ทัวร์บนทางทัวร์ (ตัวควบคุม)");
  });
  await st2("V-8", "สินค้าเรือที่มองเห็น + รอบนับที่นั่ง (ไม่มีผัง) ของสินค้าเดียวกัน: t ของรอบนั้น ⇒ SLOT_CLOSED · ไม่มี hold · รอบมีผังของสินค้าเดียวกันถือได้ (ตัวควบคุม)", async () => {
    const f = await la(); const sd = await fixt("รอบนับที่นั่งของสินค้าเรือ", () => mkSeatDep(f.p, laDate())); const s0 = await snap([sd]);
    const r = await bk("startBookHold", true, { shop: SA, productSlug: f.slug, kind: "liveaboard", form: { d: await depDate(sd), t: slotT(tA, sd), c: (await crefs(f.d, ["D1"])).join(","), "n.ADULT": "2", nonce: nonceOf(tA, "hold", NOW), seen: String(IMG03.payable) }, acceptLanguage: "th", clientKey: pck() });
    ERR(r, "SLOT_CLOSED", "รอบไม่มีผัง"); await sameSnap(s0, [sd], "V-8");
    okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }), "รอบมีผัง");
  });
  groupLine("V");

  // ═══════════════ S หน้าทัวร์สาธารณะไม่เห็นเรือ (golden · เขียวตั้งแต่รอบ 0) ═══════════════
  section("S", "ทางทัวร์เดิม (ไม่มี kind) · หน้ารายการ · หน้าสินค้า · ทริปอื่นวันเดียวกัน · ฝัง/LIFF ไม่เห็นสินค้าเรือ");
  await st("S-1", "ทางทัวร์ (ไม่มี kind) quoteBookSelection/startBookHold บน slug เรือ ACTIVE ⇒ NOT_FOUND รูปเดียวกับ slug ไม่มีจริง · loadBookLive ⇒ NOT_FOUND", async () => {
    const f = await la();
    eq(await nfShape(f.slug, { kind: false }), NF, "ทางทัวร์ + slug เรือ");
    const lv = await pcall(TPUB, TPI.err, "loadBookLive", false, { shop: SA, productSlug: f.slug, query: { d: await depDate(f.d) }, clientKey: pck() }, { now: NOW });
    eq([lv.ok, lv.code], [false, "NOT_FOUND"], "loadBookLive");
  });
  await st("S-2", "หน้ารายการร้าน (loadBookShopVM) มีทัวร์ ไม่มี slug เรือ", async () => {
    const f = await lafx(); const t = await tour1();
    const r = await pcall(TPUB, TPI.err, "loadBookShopVM", false, { shop: SA, lang: "th" }); okR(r, "loadBookShopVM"); const s = JSON.stringify(r.vm);
    ok(s.includes(t.slug) && !s.includes(f.p.slug), `รายการ: ทัวร์ ${s.includes(t.slug)} · เรือ ${s.includes(f.p.slug)}`);
  });
  await st("S-3", "หน้าสินค้าทัวร์ (loadBookProductVM · openBookProduct) บน slug เรือ ⇒ NOT_FOUND · บน slug ทัวร์ ⇒ ok (ตัวควบคุม)", async () => {
    const f = await la(); const t = await tour1();
    for (const slug of [f.slug]) {
      eq(R(await pcall(TPUB, TPI.err, "loadBookProductVM", false, { shop: SA, productSlug: slug, lang: "th" }, { now: NOW })).code, "NOT_FOUND", "loadBookProductVM เรือ");
      eq(R(await pcall(TPUB, TPI.err, "openBookProduct", false, { shop: SA, productSlug: slug, query: {}, clientKey: pck(), countView: false }, { now: NOW })).code, "NOT_FOUND", "openBookProduct เรือ");
    }
    okR(await pcall(TPUB, TPI.err, "loadBookProductVM", false, { shop: SA, productSlug: t.slug, lang: "th" }, { now: NOW }), "loadBookProductVM ทัวร์");
  });
  await st("S-4", "\"ทริปอื่นวันเดียวกัน\" (loadSameDayProducts) วันที่มีทั้งทัวร์ 2 และเรือ ⇒ มีทัวร์ 2 ไม่มีเรือ", async () => {
    const f = await la(); const t2 = await mkTour("t2"); const date = await depDate(f.d); await fixt("รอบทัวร์ 2 วันเดียวกับเรือ", () => mkSeatDep(t2, date));
    const t1 = await tour1();
    const xs = asArr(await (PUBB?.loadSameDayProducts as AnyFn)({ tenantId: tA, unitId: uA }, { date, excludeProductId: t1.id, need: 1, locale: "th", take: 20 }));
    const slugs = xs.map((x) => String(x.slug));
    ok(slugs.includes(t2.slug) && !slugs.includes(f.slug), `รายการ ${fmt(slugs)}`);
  });
  await st("S-5", "เฟรมฝัง: openBookEmbed สินค้าเรือ ⇒ ไม่ผ่าน · LIFF: บริการ PUBLIC+LIFF เหมา D1 ⇒ SLOT_CLOSED BERTH_CHANNEL_CLOSED (ปิดจน L1.12)", async () => {
    const f = await la();
    eq(R(await pcall(TPUB, TPI.err, "openBookEmbed", false, { shop: SA, product: f.slug, origin: "https://example.test", clientKey: pck() }, { now: NOW })).ok, false, "openBookEmbed");
    closedCh(await qt(PUBC({ ch: "LIFF" }), [bl(f.p, f.d, await cabs(f.d, ["D1"]))]), "LIFF");
    closedCh(await qt(PUBC({ ch: "EMBED" }), [bl(f.p, f.d, await cabs(f.d, ["D1"]))]), "EMBED");
  });
  groupLine("S");

  // ═══════════════ F ฟอร์มเคบิน · ref ═══════════════
  section("F", "ฟอร์ม c=<ref,…> + n.* → wholeCabinIds · ประเภทเดียว · ≤ 10 คน · คนเท่าเตียงหลัก · ref ผิด = ไม่พบ · ไม่ว่าง = CABIN_TAKEN");
  await st2("F-1", "เหมา D1 ผู้ใหญ่ 2: hold PAYMENT ACTIVE 1 ตัว · unitIds = เตียงหลัก D1 ทั้งสอง · idempotencyKey \"pub:\" · เตียง HELD · ตะกร้า WEB · ข้อคงที่", async () => {
    const f = await la(); const r = okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }), "ถือ");
    const hs = await holdsOfTok(r.basketToken); eq(hs.length, 1, "hold");
    const h = hs[0] ?? {}; eq([h.status, h.purpose, sorted(strs(h.unitIds)), String(h.idempotencyKey ?? "").slice(0, 4)], ["ACTIVE", "PAYMENT", sorted(await ids(f.d, ["D1"])), "pub:"], "hold");
    eq((await unitsOf(f.d)).filter((u) => u.status === "HELD").map((u) => u.cab).sort(), ["D1", "D1"], "เตียง HELD");
    eq(R(await basketOf(r.basketToken)).status, "OPEN", "ตะกร้า"); await binv(f.d, "F-1");
  });
  await st2("F-2", "เหมา D2+D3 (ประเภท D เดียวกัน) ผู้ใหญ่ 4 ⇒ hold เดียว 4 เตียงหลัก · ยอด = บริการ (2 × D) · ข้อคงที่", async () => {
    const f = await la(); const seen = await svcSeen(f.p, f.d, ["D2", "D3"], { a: 4 }); eq(seen, 2 * IMG03.payable, "ยอดบริการ");
    const r = okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D2", "D3"]), pax: { a: 4 }, seen }), "ถือ");
    const hs = await holdsOfTok(r.basketToken); eq([hs.length, sorted(strs(hs[0]?.unitIds))], [1, sorted(await ids(f.d, ["D2", "D3"]))], "hold"); await binv(f.d, "F-2");
  });
  await st2("F-3", "เหมา D4 ผู้ใหญ่ 2 + ทารก 1 (ทารกไม่กินเตียง) ⇒ ถือได้ · ยอด = บริการ", async () => {
    const f = await la(); const seen = await svcSeen(f.p, f.d, ["D4"], { a: 2, i: 1 });
    okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D4"]), pax: { a: 2, i: 1 }, seen }), "ถือ"); await binv(f.d, "F-3");
  });
  await st2("F-4", "Q8 ต่างประเภท (D1 + S1 · ผู้ใหญ่ 4) ⇒ INVALID[c] · ไม่มีตะกร้า/hold · ไม่กินถังถือของเครื่อง", async () => {
    const f = await la(); const s0 = await snap([f.d]); const ck = pck();
    invalid(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1", "S1"]), pax: { a: 4 }, ck }), "c", "ต่างประเภท");
    await sameSnap(s0, [f.d], "F-4"); eq(await n1(`SELECT count(*)::int AS n FROM "ChatRateBucket" WHERE key = $1`, [`trips:hold:${tA}:${ck}`]), 0, "ถังถือ");
  });
  await st2("F-5", "เพดานคน/คำขอ ≤ 10: S1–S5 + ผู้ใหญ่ 10 + เด็ก 2 ⇒ INVALID[pax] · ref 11 ตัว ⇒ INVALID[c] · ไม่มีการเขียน", async () => {
    const f = await la(); const s0 = await snap([f.d]);
    invalid(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["S1", "S2", "S3", "S4", "S5"]), pax: { a: 10, c: 2 } }), "pax", "12 คน");
    invalid(await laHold({ slug: f.slug, dep: f.d, refs: [...(await crefs(f.d, ["S1", "S2", "S3", "S4", "S5", "D1", "D2", "D3", "D4", "F1"])), fakeRef()], pax: { a: 10 } }), "c", "ref 11 ตัว");
    await sameSnap(s0, [f.d], "F-5");
  });
  await st2("F-6", "Q4 คนเดียวห้อง 2 เตียง (D1 ผู้ใหญ่ 1) · คนเกินเตียง (D1 ผู้ใหญ่ 3) ⇒ INVALID[pax] ไม่มีจำนวนเตียง/คนในผล · ไม่มีการเขียน", async () => {
    const f = await la(); const s0 = await snap([f.d]);
    for (const a of [1, 3]) { const r = await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]), pax: { a } }); invalid(r, "pax", `ผู้ใหญ่ ${a}`); ok(!/nBeds|nPax/.test(JSON.stringify(r)), `รั่ว ${fmt(r)}`); }
    await sameSnap(s0, [f.d], "F-6");
  });
  await st2("F-7", "ref ปลอม / ref ของรอบอื่น (ผังเดียวกัน) / ref ของร้านอื่น ⇒ ผลเดียวกัน INVALID[c] (code · fields · reason) · ไม่มีการเขียน", async () => {
    const f = await la(); const g = await la(); const vb = await fixt("เรือร้าน B", () => mkVes("LB2", { t: tB, u: uB })); const pb = await fixt("สินค้าเรือร้าน B", () => mkProd(vb, { status: "ACTIVE" })); const db = await fixt("รอบร้าน B", () => mkBerthDep(vb, pb, laDate()));
    const s0 = await snap([f.d]);
    const cand: [string, string][] = [["ปลอม", fakeRef()], ["รอบอื่น", (await crefs(g.d, ["D1"]))[0] ?? ""], ["ร้านอื่น", (await crefs(db, ["D1"], tB))[0] ?? ""]];
    const out: unknown[] = [];
    for (const [n, ref] of cand) { const r = await laHold({ slug: f.slug, dep: f.d, refs: [ref] }); invalid(r, "c", n); out.push([r.code, fieldsOf(r), r.reason ?? null]); }
    eq(new Set(out.map((x) => JSON.stringify(x))).size, 1, `ผล ${fmt(out)}`); await sameSnap(s0, [f.d], "F-7");
  });
  await st2("F-8", "c ผิดรูป (ว่าง · ตัวใหญ่ · ซ้ำ · ลงท้าย , · ไม่ใช่สตริง · ไม่ส่ง) ⇒ INVALID[c] · ไม่มีการเขียน", async () => {
    const f = await la(); const [r1] = await crefs(f.d, ["D1"]); const s0 = await snap([f.d]);
    for (const [n, c] of [["ว่าง", ""], ["ตัวใหญ่", "ABCDEFGHIJKL"], ["ซ้ำ", `${r1},${r1}`], ["ลงท้าย ,", `${r1},`], ["อาร์เรย์", [r1]], ["ยาว", "a".repeat(500)]] as [string, unknown][])
      invalid(await laHold({ slug: f.slug, dep: f.d, c }), "c", n);
    const form = await laFormOf({ slug: f.slug, dep: f.d, refs: [r1 ?? ""] }); delete form.c;
    invalid(await laHoldF({ slug: f.slug, dep: f.d }, form), "c", "ไม่ส่ง c");
    await sameSnap(s0, [f.d], "F-8");
  });
  const takenShape = (r: Rec, what: string) => { ERR(r, "CABIN_TAKEN", what); failKeysOk(r, what, ["ok", "code", "shopSlug", "back", "lang"]); };
  await st2("F-9", "เคบินที่ร้านถืออยู่ (STAFF ถือ D1) ⇒ CABIN_TAKEN · คีย์ {ok code shopSlug back lang} เท่านั้น (ไม่บอกว่าใครถือ/ถึงเมื่อไร) · ไม่มีการเขียน · ข้อคงที่", async () => {
    const f = await la(); await fixt("STAFF ถือ D1", async () => { await holdBOk(SC(), [bl(f.p, f.d, await cabs(f.d, ["D1"]))]); });
    const s0 = await snap([f.d]); const r = await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) });
    takenShape(r, "ถืออยู่"); await sameSnap(s0, [f.d], "F-9"); await binv(f.d, "F-9");
  });
  await st2("F-10", "เคบินขายแล้ว (STAFF จอง D2) · เคบินที่ร้านปิด 1 เตียงหลัก (Z1 ผู้ใหญ่ 2) ⇒ CABIN_TAKEN รูปเดียวกับ F-9 · ไม่มีการเขียน", async () => {
    const f = await la(); await fixt("STAFF จอง D2", async () => { okR(await bookNowB(SC(), [bl(f.p, f.d, await cabs(f.d, ["D2"]))]), "bookTripsNow"); });
    const s0 = await snap([f.d]); takenShape(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D2"]) }), "ขายแล้ว"); await sameSnap(s0, [f.d], "F-10 ขายแล้ว");
    const vz = await fixt("เรือ Z1 ปิดเตียง", () => mkVes("LZ", { spec: [...SPEC08, cD("Z1", [["1", "SINGLE"], ["2", "SINGLE", false]])] }));
    const pz = await fixt("สินค้า LZ", () => mkProd(vz, { status: "ACTIVE" })); const dz = await fixt("รอบ LZ", () => mkBerthDep(vz, pz, laDate())); LA_DEPS.push(dz);
    const s1 = await snap([dz]); takenShape(await laHold({ slug: pz.slug, dep: dz, refs: await crefs(dz, ["Z1"]) }), "ปิดบางเตียง"); await sameSnap(s1, [dz], "F-10 ปิดบางเตียง");
    await binv(f.d, "F-10"); await binv(dz, "F-10");
  });
  await st2("F-11", "ด่านเดิมของทางทัวร์บนทางเรือ: ไม่มี t ⇒ INVALID[t] · seen ผิด ⇒ PRICE_CHANGED {totalSatang 6,940,000} · nonce ขยะ ⇒ INVALID[nonce] · ออกพร้อมส่ง ⇒ TOO_FAST · เก่า 8,000 วิ ⇒ STALE_FORM · ไม่มีการเขียน", async () => {
    const f = await la(); const refs = await crefs(f.d, ["D1"]); const s0 = await snap([f.d]); const base = { slug: f.slug, dep: f.d, refs };
    invalid(await laHold({ ...base, noT: true }), "t", "ไม่มี t");
    const pc = await laHold({ ...base, seen: IMG03.payable - 100 }); ERR(pc, "PRICE_CHANGED", "seen ผิด"); eq(pc.totalSatang, IMG03.payable, "totalSatang"); failKeysOk(pc, "PRICE_CHANGED");
    invalid(await laHold({ ...base, extra: { nonce: "x".repeat(30) } }), "nonce", "nonce ขยะ");
    ERR(await laHold({ ...base, extra: { nonce: nonceOf(tA, "hold", NOW, 0) } }), "TOO_FAST", "ออกพร้อมส่ง");
    ERR(await laHold({ ...base, extra: { nonce: nonceOf(tA, "hold", NOW, 8_000_000) } }), "STALE_FORM", "เก่า");
    await sameSnap(s0, [f.d], "F-11");
  });
  await st2("F-12", "ส่งฟอร์มเดิมซ้ำ (nonce เดิม) ⇒ ตะกร้าเดิม hold เดียว · sel ไม่มี id ภายใน (ถอด JSON แล้วไม่มี id เคบิน/รอบ/สินค้า)", async () => {
    const f = await la(); const o = { slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }; const form = await laFormOf(o);
    const a = okHold(await laHoldF(o, form), "ครั้งแรก"); const b = okHold(await laHoldF(o, form), "ครั้งสอง");
    eq(b.basketToken, a.basketToken, "ตะกร้า"); eq((await holdsOfTok(a.basketToken)).length, 1, "hold");
    const js = selJson(a.sel); ok(js.length > 0, "ถอด sel ไม่ได้");
    const leak = [f.d, f.p.id, ...(await cabs(f.d, ["D1"])), ...(await ids(f.d, ["D1"]))].filter((x) => js.includes(x)); eq(leak, [], "sel มี id ภายใน");
    await binv(f.d, "F-12");
  });
  await st2("F-13", "quoteBookSelection ทางเรือ: c D1 + ผู้ใหญ่ 2 ⇒ summary.totalSatang 6,940,000 + nonce (ฟอร์มถือ) · ไม่มี c ⇒ summary null · ต่างประเภท ⇒ INVALID[c]", async () => {
    const f = await la(); const refs = await crefs(f.d, ["D1"]);
    const a = await laQuote({ slug: f.slug, dep: f.d, refs }); okR(a, "มี c"); eq([R(a.summary).totalSatang, typeof a.nonce], [IMG03.payable, "string"], "สรุป");
    const b = await laQuote({ slug: f.slug, dep: f.d }); okR(b, "ไม่มี c"); eq(b.summary ?? null, null, "ไม่มี c: summary");
    invalid(await laQuote({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1", "S1"]), pax: { a: 4 } }), "c", "ต่างประเภท");
  });
  groupLine("F");

  // ═══════════════ H ยืนยัน · QR มัดจำ ═══════════════
  section("H", "หน้ายืนยัน → ยืนยัน (PAY_NOW) → การจอง HOLD + QR มัดจำสูตรเดิม · ปล่อยถือ");
  await st2("H-1", "loadBookCheckout ทางเรือ ⇒ ok · summary.totalSatang 6,940,000 · form.nonce · holdUntil", async () => {
    const f = await la(); const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }), "ถือ");
    const r = await pCheckout(h, at(10_000)); okR(r, "checkout"); const vm = R(r.vm);
    eq([R(vm.summary).totalSatang, typeof R(vm.form).nonce, typeof vm.holdUntil], [IMG03.payable, "string", "string"], "vm");
  });
  await st2("H-2", "confirmBookHold ⇒ token · การจอง HOLD · hold PAYMENT ACTIVE ผูกการจอง · เตียง D1 HELD (ยังไม่ SOLD จนรับเงิน) · ข้อคงที่", async () => {
    await payProfile(); const b = await laBooked();
    eq((await bkRow(b.id)).status, "HOLD", "สถานะการจอง");
    const hs = await holdsOfTok(b.h.basketToken); eq(hs.map((x) => [x.status, x.purpose, x.bookingId]), [["ACTIVE", "PAYMENT", b.id]], "hold");
    eq((await unitsOf(b.d)).filter((u) => u.cab === "D1").map((u) => u.status), ["HELD", "HELD"], "เตียง"); await binv(b.d, "H-2");
  });
  await st2("H-3", `หน้าการจอง ⇒ state PAY · totalSatang ${IMG03.payable} · pay.amountSatang = มัดจำ ${IMG03.deposit} = tripPaymentIntent ของบริการ · งวด DEPOSIT ${IMG03.deposit} + BALANCE ${IMG03.balance}`, async () => {
    await payProfile(); const b = await laBooked(); const r = await pRes(b.token, at(MIN)); okR(r, "openBookReservation"); const vm = R(r.vm);
    eq([vm.state, vm.totalSatang, R(vm.pay).amountSatang], ["PAY", IMG03.payable, IMG03.deposit], "หน้า");
    const pi = V(await tsoft("tripPaymentIntent", PUBC({ now: at(MIN) }), { publicToken: b.token }), "tripPaymentIntent"); eq(pi.amountSatang, IMG03.deposit, "QR บริการ");
    eq((await q<Rec>(`SELECT kind, "amountSatang" a FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [b.id])).map((x) => [x.kind, num(x.a)]), [["DEPOSIT", IMG03.deposit], ["BALANCE", IMG03.balance]], "งวด");
  });
  await st2("H-4", "ปล่อยถือจากหน้ายืนยัน (releaseBookHold) ⇒ ok · back = หน้าเรือ (kind liveaboard · c เดิม · n.* เดิม) · hold RELEASED · เตียงกลับ FREE · ข้อคงที่", async () => {
    const f = await la(); const refs = await crefs(f.d, ["D1"]); const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs }), "ถือ");
    const r = await bk("releaseBookHold", true, { shop: SA, basketToken: h.basketToken, sel: h.sel, clientKey: pck() }, at(MIN)); okR(r, "release");
    laRehold(r.back, f.slug, { d: await depDate(f.d), t: slotT(tA, f.d) }, refs, { "n.ADULT": "2" }, "back");
    eq((await holdsOfTok(h.basketToken)).map((x) => x.status), ["RELEASED"], "hold"); eq((await unitsOf(f.d)).filter((u) => u.cab === "D1").map((u) => u.status), ["FREE", "FREE"], "เตียง"); await binv(f.d, "H-4");
  });
  groupLine("H");

  // ═══════════════ E หมดเวลา · ลิงก์ถือใหม่ (B3) ═══════════════
  section("E", "หมดเวลา ⇒ HOLD_EXPIRED + rehold ที่พาเคบินกลับ · ลูกค้าไม่มี REHOLD · ไม่ถือให้อัตโนมัติ");
  await st2("E-1", "หน้ายืนยัน + ยืนยัน ที่ +11 นาที (เหลือ < 5 นาที) ⇒ HOLD_EXPIRED + rehold {kind liveaboard · slug · d m t · c เดิม · n.ADULT 2 · ไม่มี a} · ฟิลด์ onExpired=REHOLD ในฟอร์มไม่มีผล · ไม่มีการจอง/hold ใหม่", async () => {
    const f = await la(); const refs = await crefs(f.d, ["D1"]); const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs }), "ถือ");
    const late = at(11 * MIN); const n0 = [await nHolds(), await nBookings()]; const dep = { d: await depDate(f.d), t: slotT(tA, f.d) };
    const a = await pCheckout(h, late); ERR(a, "HOLD_EXPIRED", "checkout"); laRehold(a.rehold, f.slug, dep, refs, { "n.ADULT": "2" }, "checkout rehold");
    const b = await pConfirm(h, { now: late, extra: { onExpired: "REHOLD" } }); ERR(b, "HOLD_EXPIRED", "confirm"); laRehold(b.rehold, f.slug, dep, refs, { "n.ADULT": "2" }, "confirm rehold");
    eq([await nHolds(), await nBookings()], n0, "ไม่มี hold/การจองใหม่"); await binv(f.d, "E-1");
  });
  await st("E-2", "บริการ: confirmTrips PUBLIC เหมาเคบิน + onExpired REHOLD ⇒ VALIDATION fields [onExpired] (a1a SN-6 · ลูกค้าไม่มี REHOLD)", async () => {
    const f = await la(); const h = await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, ["D3"]))], "ถือ PUBLIC");
    const r = await pubConfirm(h, { onExpired: "REHOLD" }); ok(r.ok === false && r.code === "VALIDATION" && strs(R(r.details).fields).includes("onExpired"), `ได้ ${fmt(r)}`); await binv(f.d, "E-2");
  });
  await st2("E-3", "ลิงก์ถือใหม่ใช้ได้จริง: หลังตัวกวาด (+16 นาที) ฟอร์มจาก rehold.query + nonce ใหม่ ⇒ ถือ D1 เดิมได้ (ไม่ถือให้อัตโนมัติก่อนหน้า) · ข้อคงที่", async () => {
    const f = await la(); const refs = await crefs(f.d, ["D1"]); const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs }), "ถือ");
    const a = await pCheckout(h, at(11 * MIN)); ERR(a, "HOLD_EXPIRED", "checkout");
    sweepOk(await sweep(at(16 * MIN)), "กวาด"); eq((await unitsOf(f.d)).filter((u) => u.cab === "D1").map((u) => u.status), ["FREE", "FREE"], "หลังกวาด");
    const qy = R(R(a.rehold).query); const later = at(16 * MIN);
    const r = await laHoldF({ slug: f.slug, dep: f.d, now: later }, { ...qy, nonce: nonceOf(tA, "hold", later), seen: String(IMG03.payable) });
    okHold(r, "ถือใหม่จาก rehold"); await binv(f.d, "E-3");
  });
  await st2("E-4", "การจองเรือที่หมดเวลา (ยืนยันแล้วไม่จ่าย → ตัวกวาด +30 นาที): หน้าการจอง state EXPIRED · expired.rehold.href = /book/<ร้าน>/l/<slug>?… มี c เดิม + n.ADULT=2 ไม่มี a= · เตียง FREE · ไม่ถือให้อัตโนมัติ · ข้อคงที่", async () => {
    await payProfile(); const b = await laBooked(); sweepOk(await sweep(at(30 * MIN)), "กวาด"); eq((await bkRow(b.id)).status, "EXPIRED", "การจอง");
    const n0 = await nHolds(); const r = await pRes(b.token, at(31 * MIN)); okR(r, "openBookReservation"); const vm = R(r.vm); eq(vm.state, "EXPIRED", "state");
    const href = String(R(R(vm.expired).rehold).href ?? ""); const u = new URL(href, "https://x.test");
    eq(u.pathname, `/book/${SA}/l/${b.slug}`, `path ${href}`);
    eq([sorted((u.searchParams.get("c") ?? "").split(",").filter(Boolean)), u.searchParams.get("n.ADULT"), u.searchParams.has("a")], [sorted(b.refs), "2", false], `query ${href}`);
    eq(await nHolds(), n0, "ถือให้อัตโนมัติ"); await binv(b.d, "E-4");
  });
  groupLine("E");

  // ═══════════════ Q ลูกค้ายกเลิกเอง (Q6) ═══════════════
  section("Q", "Q6: การจองเรือ ⇒ ปิดยกเลิกเอง (CONTACT_SHOP) ก่อนแตะเงิน · ทัวร์เหมือนเดิม");
  const sNonce = (token: string, now: Date) => String(pfn(TSELF, "issueSelfFormNonce", TSI.err)({ now: new Date(now.getTime() - 60_000), scope: { tenantId: tA, purpose: "verify", token } }));
  const verify = (token: string, now: Date, la2: boolean) => pcall(TSELF, TSI.err, "verifyBookSelf", la2, { shop: SA, token, form: { phone: PHONE.get(token) ?? "", nonce: sNonce(token, now) }, clientKey: pck() }, { now });
  await st2("Q-1", "หน้าการจองเรือ (HOLD): vm.manage = {cancel null · block CONTACT_SHOP} · selfVerifyNonce null", async () => {
    await payProfile(); const b = await laBooked(); const r = await pRes(b.token, at(MIN)); okR(r, "openBookReservation");
    const m = R(R(r.vm).manage); eq([m.cancel ?? null, m.block ?? null, R(r.vm).selfVerifyNonce ?? null], [null, "CONTACT_SHOP", null], "manage");
  });
  await st2("Q-2", "verifyBookSelf การจองเรือ ⇒ NOT_ALLOWED {block CONTACT_SHOP} · quoteBookSelfCancel/cancelBookSelf (grant ปลอม) ⇒ ไม่สำเร็จ · ไม่มีคำขอคืน · การจองยัง HOLD · เตียงไม่ถูกแตะ", async () => {
    await payProfile(); const b = await laBooked(); const fp0 = await fpUnits(b.d); const now = at(2 * MIN);
    const v = await verify(b.token, now, true); eq([v.ok, v.code, v.block], [false, "NOT_ALLOWED", "CONTACT_SHOP"], `verify ${fmt(v)}`);
    const g = `g1.1.${"A".repeat(22)}`;
    eq((await pcall(TSELF, TSI.err, "quoteBookSelfCancel", true, { shop: SA, token: b.token, grant: g, clientKey: pck() }, { now })).ok, false, "quote");
    eq((await pcall(TSELF, TSI.err, "cancelBookSelf", true, { shop: SA, token: b.token, grant: g, form: { seen: "0", accept: "on", nonce: "x" }, clientKey: pck() }, { now })).ok, false, "cancel");
    eq([await n1(`SELECT count(*)::int AS n FROM "TripRefundRequest" WHERE "bookingId" = $1`, [b.id]), (await bkRow(b.id)).status, await fpUnits(b.d)], [0, "HOLD", fp0], "ไม่มีการเขียน"); await binv(b.d, "Q-2");
  });
  await st("Q-3", "[golden] การจองทัวร์ HOLD: manage.cancel UNPAID · block null · verifyBookSelf ⇒ grant", async () => {
    await payProfile(); const b = await tourBooked(); const r = await pRes(b.token, at(MIN), false); okR(r, "openBookReservation ทัวร์");
    const m = R(R(r.vm).manage); eq([m.cancel, m.block ?? null], ["UNPAID", null], "manage");
    const v = await verify(b.token, at(2 * MIN), false); ok(v.ok === true && typeof v.grant === "string", `verify ${fmt(v)}`);
  });
  groupLine("Q");

  // ═══════════════ A ?a= · ?s= บนหน้าเรือ (Q7) ═══════════════
  section("A", "Q7: ?a= บนเรือตัดทิ้งเงียบก่อนบริการ · ?s= ใช้ได้ · ทัวร์ผูกลิงก์เดิม");
  await st2("A-1", "ฟอร์มเรือ + a=<รหัสลิงก์ทั้งร้านที่ใช้ได้> ⇒ ถือได้ · ตะกร้าไม่มี linkId · sel ไม่มี ra · ไม่มีแถวคอมฯ · quoteBookSelection a= ⇒ ไม่มีบรรทัดส่วนลดเอเจนซี่", async () => {
    const g = await agFx(); const f = await la(); const refs = await crefs(f.d, ["D1"]); const comm0 = await n1(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "tenantId" = $1`, [tA]);
    const qr = await laQuote({ slug: f.slug, dep: f.d, query: { d: await depDate(f.d), t: slotT(tA, f.d), c: refs.join(","), "n.ADULT": "2", a: g.code } }); okR(qr, "quote a=");
    eq([R(qr.summary).totalSatang, JSON.stringify(qr).includes("AGENT_DISCOUNT")], [IMG03.payable, false], "quote ไม่มีส่วนลดเอเจนซี่");
    const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs, extra: { a: g.code } }), "ถือ a=");
    eq(R(R(await basketOf(h.basketToken)).attribution).linkId ?? null, null, "ตะกร้า linkId"); ok(!/"ra"/.test(selJson(h.sel)), `sel มี ra ${selJson(h.sel)}`);
    eq(await n1(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "tenantId" = $1`, [tA]), comm0, "แถวคอมฯ"); await binv(f.d, "A-1");
  });
  await st2("A-2", "ฟอร์มเรือ + s=<รหัสพนักงาน> ⇒ ถือได้ · ตะกร้า attribution.staffUserId = เจ้าของร้าน", async () => {
    const f = await la(); const s = String(pfn(TPUB, "bookPublicRef", TPI.err)(SECRET, tA, "staff", U.oa));
    const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]), extra: { s } }), "ถือ s=");
    eq(R(R(await basketOf(h.basketToken)).attribution).staffUserId ?? null, U.oa, "staffUserId"); await binv(f.d, "A-2");
  });
  await st("A-3", "[golden] ทัวร์ + a=<รหัสเดียวกัน> ⇒ ตะกร้าผูก linkId (ตัวควบคุมว่ารหัสใช้ได้จริง)", async () => {
    const g = await agFx(); const { t, d } = await tourDep(); const seen = await tourSeen(t, d, { extra: { a: g.code } });
    const h = await tourHoldF(t, await tourFormOf(t, d, { seen, extra: { a: g.code } })); okR(h, "ถือทัวร์ a=");
    eq(R(R(await basketOf(h.basketToken)).attribution).linkId ?? null, g.linkId, "linkId");
  });
  groupLine("A");

  // ═══════════════ G เอเจนซี่ไม่เห็นเรือ (M6) ═══════════════
  section("G", "M6: agentAvailability · พอร์ทัล · หน้าลิงก์ · สร้างลิงก์ ไม่เห็น/ไม่รับสินค้าเรือ ACTIVE · ทัวร์เดิม");
  await st2("G-1", "agentAvailability สินค้าเรือ ACTIVE ⇒ ผลเท่ากับ productId ที่ไม่มีจริงทุกบิต · ทางในขอบเขตพอร์ทัล (agentAvailabilityInScope) เช่นกัน", async () => {
    const g = await agFx(); const f = await la();
    const none = await agAvail(g, rid("nope")); eq(await agAvail(g, f.p.id), none, "agentAvailability");
    const sc = scopeOf(g); const inS = (pid: string) => pcall(AGSI.mod, AGSI.err, "agentAvailabilityInScope", false, sc, { productId: pid, from: "2027-07-01", to: "2027-07-31" }, { now: NOW });
    eq(await inS(f.p.id), await inS(rid("nope")), "agentAvailabilityInScope");
  });
  await st("G-2", "[golden] พอร์ทัล portalCatalogOf: มีทัวร์ · ไม่มีสินค้าเรือ (agent-portal.ts:273 เดิม)", async () => {
    const g = await agFx(); const f = await lafx(); const t = await tour1();
    const r = await pcall(APTI.mod, APTI.err, "portalCatalogOf", false, scopeOf(g), {}, { now: NOW }); okR(r, "portalCatalogOf"); const s = JSON.stringify(r);
    ok(s.includes(t.id) && !s.includes(f.p.id), `พอร์ทัล: ทัวร์ ${s.includes(t.id)} · เรือ ${s.includes(f.p.id)}`);
  });
  await st2("G-3", "หน้าลิงก์ขาย (loadAgentLinksVM) vm.products มีทัวร์ ACTIVE · ไม่มีสินค้าเรือ ACTIVE", async () => {
    const f = await lafx(); const t = await tour1();
    const r = await pcall(ALVI.mod, ALVI.err, "loadAgentLinksVM", false, { tenantId: tA, actorUserId: U.oa }, { unitId: uA }, { now: NOW }); okR(r, "loadAgentLinksVM");
    const idsP = asArr(R(r.vm).products).map((x) => String(x.id)); ok(idsP.includes(t.id) && !idsP.includes(f.p.id), `products ${fmt(idsP.length)} ทัวร์ ${idsP.includes(t.id)} เรือ ${idsP.includes(f.p.id)}`);
  });
  await st2("G-4", "createAgentLink productId = สินค้าเรือ ACTIVE ⇒ ไม่สำเร็จ · ไม่มีแถว AgentLink ของสินค้าเรือ · ทัวร์ ⇒ สำเร็จ (ตัวควบคุม)", async () => {
    const g = await agFx(); const f = await lafx(); const t = await tour1(); const cl = AGMI.mod?.createAgentLink as AnyFn;
    const r = R(await cl({ tenantId: tA, actorUserId: U.oa }, { agentAccountId: g.acc, productId: f.p.id, showBrand: true, idempotencyKey: key() }));
    eq(r.ok, false, `ลิงก์เรือ ${fmt(r)}`); eq(await n1(`SELECT count(*)::int AS n FROM "AgentLink" WHERE "productId" = $1`, [f.p.id]), 0, "แถวลิงก์เรือ");
    eq(R(await cl({ tenantId: tA, actorUserId: U.oa }, { agentAccountId: g.acc, productId: t.id, showBrand: true, idempotencyKey: key() })).ok, true, "ลิงก์ทัวร์");
  });
  await st("G-5", "[golden] agentAvailability ทัวร์: ok · จำนวน SQL เท่าฐาน (ตรึงรอบ 0)", async () => {
    const g = await agFx(); const t = await tour1(); await agAvail(g, t.id);
    const { r, sql } = await sqlOf(() => agAvail(g, t.id)); okR(r, "agentAvailability ทัวร์"); ok(asArr(r.items).length > 0, "ไม่มีรอบ"); tpinned("tourAgentAvailSql", sql.length);
  });
  groupLine("G");

  // ═══════════════ K ถัง · เพดาน · ยิงพร้อมกัน ═══════════════
  section("K", "เพดาน X31 + retryAfterSec ช่วงกว้าง · ถังต่อรอบ 3/ชม. · 10 เครื่องเคบินเดียว");
  await st2("K-1", "X31 ทางเรือ: D1–D4 (8 เตียง) + F1 (2) ถือที่ −7 นาที · เครื่องที่สาม S1 ⇒ SLOT_BUSY · retryAfterSec เป็นพหุคูณ 300 ใน [300, 3600] (ไม่ใช่ค่าดิบ ~480) · ไม่มีการเขียน", async () => {
    const f = await la(); const t0 = at(-7 * MIN);
    okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1", "D2", "D3", "D4"]), pax: { a: 8 }, seen: await svcSeen(f.p, f.d, ["D1", "D2", "D3", "D4"], { a: 8 }), now: t0 }), "ตะกร้า 1");
    okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["F1"]), pax: { a: 2 }, seen: await svcSeen(f.p, f.d, ["F1"], { a: 2 }), now: t0 }), "ตะกร้า 2");
    const s0 = await snap([f.d]);
    const r = await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["S1"]), pax: { a: 2 }, seen: 5_940_000 }); ERR(r, "SLOT_BUSY", "ตะกร้า 3");
    const ra = r.retryAfterSec; ok(typeof ra === "number" && ra % 300 === 0 && ra >= 300 && ra <= 3600, `retryAfterSec ${fmt(ra)}`); failKeysOk(r, "SLOT_BUSY");
    await sameSnap(s0, [f.d], "K-1"); await binv(f.d, "K-1");
  });
  await st2("K-2", "ถังต่อรอบต่อเครื่อง (BOOK_SLOT_HOLD_PER_HOUR 3) ใช้กับทางเรือ: เครื่องเดียวถือ D1 D2 D3 ได้ · ครั้งที่ 4 (D4) ⇒ RATE_LIMITED holdLimited · ไม่มี hold ที่ 4", async () => {
    const f = await la(); const ck = pck();
    for (const c of ["D1", "D2", "D3"]) okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, [c]), ck }), `ถือ ${c}`);
    const r = await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D4"]), ck }); eq([r.ok, r.code, r.holdLimited], [false, "RATE_LIMITED", true], `ครั้งที่ 4 ${fmt(r)}`);
    eq((await unitsOf(f.d)).filter((u) => u.cab === "D4").map((u) => u.status), ["FREE", "FREE"], "D4"); await binv(f.d, "K-2");
  });
  await st2("K-3", "10 เครื่องพร้อมกัน เคบิน D1 เดียวกัน ⇒ สำเร็จ 1 · ที่เหลือ CABIN_TAKEN|SLOT_BUSY (ไม่มี BUSY/THROW/40P01) · เตียง HELD 2 · ข้อคงที่", async () => {
    const f = await la(); const refs = await crefs(f.d, ["D1"]); const reqs: [LaReq, Rec][] = [];
    for (let i = 0; i < 10; i++) { const o: LaReq = { slug: f.slug, dep: f.d, refs }; reqs.push([o, await laFormOf(o)]); }
    const rs = await withTimeout(Promise.all(reqs.map(([o, fm]) => laHoldF(o, fm))), 120_000, "K-3");
    rs.forEach((r, i) => noDead(r, `K-3 #${i}`));
    eq(rs.filter((r) => r.ok === true).length, 1, `สำเร็จ ${fmt(rs.map((r) => r.code ?? "ok"))}`);
    ok(rs.every((r) => r.ok === true || r.code === "CABIN_TAKEN" || r.code === "SLOT_BUSY"), `ผล ${fmt(rs.map((r) => r.code ?? "ok"))}`);
    eq((await unitsOf(f.d)).filter((u) => u.status === "HELD").length, 2, "HELD"); await binv(f.d, "K-3");
  });
  groupLine("K");

  // ═══════════════ N ทางจองทัวร์ของลูกค้าเท่าเดิม (golden) ═══════════════
  section("N", "ทางทัวร์: ผล + จำนวน SQL เท่าฐาน (ตรึงรอบ 0) · rehold/back ไม่มี kind · ลิงก์ถือใหม่ /t/");
  let tourWarm = false;
  const warmTour = async () => { if (tourWarm) return; tourWarm = true; await tourBooked(); };
  await st("N-1", "quoteBookSelection ทัวร์ (มีคน) ⇒ ok + summary · จำนวน SQL เท่าฐาน", async () => {
    await warmTour(); const { t, d } = await tourDep(); await tourQuote(t, d);
    const { r, sql } = await sqlOf(() => tourQuote(t, d)); okR(r, "quote"); ok(R(r.summary).totalSatang, "summary"); tpinned("tourSelSql", sql.length);
  });
  await st("N-2", "startBookHold ทัวร์ ⇒ ok (คีย์ผลถือเดิม) · จำนวน SQL เท่าฐาน", async () => {
    await warmTour(); const { t, d } = await tourDep(); const form = await tourFormOf(t, d);
    const { r, sql } = await sqlOf(() => tourHoldF(t, form)); okHold(r, "ถือทัวร์"); tpinned("tourHoldSql", sql.length);
  });
  await st("N-3", "confirmBookHold ทัวร์ ⇒ ok token · จำนวน SQL เท่าฐาน", async () => {
    await warmTour(); const { t, d } = await tourDep(); const seen = await tourSeen(t, d); const h = await tourHoldF(t, await tourFormOf(t, d, { seen })); okR(h, "ถือ");
    const { r, sql } = await sqlOf(() => pConfirm(h, { seen, la: false })); okR(r, "ยืนยันทัวร์"); tpinned("tourConfirmSql", sql.length);
  });
  await st("N-4", "ทัวร์หมดเวลา (+11 นาที) ⇒ HOLD_EXPIRED · rehold คีย์ {productSlug, query} เท่านั้น (ไม่มี kind/c) · การจองทัวร์ที่หมดเวลา: expired.rehold.href ขึ้นต้น /book/<ร้าน>/t/", async () => {
    const { t, d } = await tourDep(); const seen = await tourSeen(t, d); const h = await tourHoldF(t, await tourFormOf(t, d, { seen })); okR(h, "ถือ");
    const a = await pCheckout(h, at(11 * MIN), false); ERR(a, "HOLD_EXPIRED", "checkout"); eq(Object.keys(R(a.rehold)).sort(), ["productSlug", "query"], "rehold"); ok(!("c" in R(R(a.rehold).query)), "c");
    await payProfile(); const b = await tourBooked(); sweepOk(await sweep(at(30 * MIN)), "กวาด");
    const r = await pRes(b.token, at(31 * MIN), false); okR(r, "หน้าการจอง"); const href = String(R(R(R(r.vm).expired).rehold).href ?? "");
    ok(href.startsWith(`/book/${SA}/t/${b.t.slug}`), `href ${href}`);
  });
  await st("N-5", "ทัวร์ฟอร์มผิด (ไม่มี t) ⇒ INVALID[t] · back คีย์ {productSlug, query} เท่านั้น · ฟิลด์ c ในฟอร์มทัวร์ไม่มีผล (ถือได้ตามเดิม)", async () => {
    const { t, d } = await tourDep(); const form = await tourFormOf(t, d); const noT: Rec = { ...form }; delete noT.t;
    const r = await tourHoldF(t, noT); invalid(r, "t", "ไม่มี t"); eq(Object.keys(R(r.back)).sort(), ["productSlug", "query"], "back");
    okHold(await tourHoldF(t, { ...form, c: fakeRef() }), "ทัวร์ + c");
  });
  groupLine("N");

  // ═══════════════ R รอบแก้ r1 (ผลผู้ตรวจโค้ดอิสระ · ผู้คุมอนุมัติเฉพาะการเพิ่มข้อ) ═══════════════ // ORACLE-EDIT L1.5a1b r1
  section("R", "r1: m-2 ช่องผิดของทางเรือ · nonce เดิม c ต่าง · kind ค่าอื่น · x.*/z ทิ้งจริง · expired.full · Q6 block เดิม"); // ORACLE-EDIT L1.5a1b r1
  await st2("R-1", "m-2: ทางเรือ n.ADULT ผิดรูป + x.<ref>/z ผิดรูป ⇒ INVALID fields มี pax · ไม่มี extras/zone · ไม่มีการเขียน", async () => { // ORACLE-EDIT L1.5a1b r1
    const f = await la(); const s0 = await snap([f.d]);
    const r = await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]), extra: { "n.ADULT": "abc", [`x.${fakeRef()}`]: "!!", z: "!!" } });
    invalid(r, "pax", "n.ADULT ผิดรูป"); const fs = fieldsOf(r) ?? []; ok(!fs.includes("extras") && !fs.includes("zone"), `fields ${fmt(fs)}`);
    await sameSnap(s0, [f.d], "R-1");
  });
  await st2("R-2", "nonce เดิมแต่ c ต่าง (D1 → D2) ⇒ STALE_FORM · hold เดิมยังเป็นเตียง D1 · ไม่มีตะกร้า/hold ใหม่ · D2 FREE · ข้อคงที่", async () => { // ORACLE-EDIT L1.5a1b r1
    const f = await la(); const o = { slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }; const form = await laFormOf(o);
    const a = okHold(await laHoldF(o, form), "ครั้งแรก D1"); const n0 = [await nBaskets(), await nHolds()];
    const r = await laHoldF(o, { ...form, c: (await crefs(f.d, ["D2"]))[0] ?? "" }); ERR(r, "STALE_FORM", "c ต่าง");
    eq([await nBaskets(), await nHolds()], n0, "ไม่มีตะกร้า/hold ใหม่");
    const hs = await holdsOfTok(a.basketToken); eq([hs.length, sorted(strs(hs[0]?.unitIds))], [1, sorted(await ids(f.d, ["D1"]))], "hold เดิม");
    eq((await unitsOf(f.d)).filter((u) => u.cab === "D2").map((u) => u.status), ["FREE", "FREE"], "D2"); await binv(f.d, "R-2");
  });
  await st2("R-3", "kind ค่าอื่น (\"tour\" · null · \"LIVEABOARD\" · 1) บน slug เรือและ slug ทัวร์ ⇒ quoteBookSelection/startBookHold = {ok:false, code:NOT_FOUND} รูปเดียว · ไม่มีการเขียน", async () => { // ORACLE-EDIT L1.5a1b r1
    const f = await la(); const { t, d } = await tourDep(); const s0 = await snap([f.d]); const out: unknown[] = [];
    for (const kind of ["tour", null, "LIVEABOARD", 1] as unknown[]) for (const [slug, dep] of [[f.slug, f.d], [t.slug, d]] as const) {
      out.push(await bk("quoteBookSelection", true, { shop: SA, productSlug: slug, kind, query: { d: await depDate(dep), t: slotT(tA, dep) }, acceptLanguage: "th", clientKey: pck() }));
      out.push(await bk("startBookHold", true, { shop: SA, productSlug: slug, kind, form: { d: await depDate(dep), t: slotT(tA, dep), c: fakeRef(), "n.ADULT": "2", nonce: nonceOf(tA, "hold", NOW), seen: "1" }, acceptLanguage: "th", clientKey: pck() }));
    }
    eq(out.filter((x) => !isDeepStrictEqual(x, { ok: false, code: "NOT_FOUND" })), [], "ผลที่ไม่ใช่ NOT_FOUND รูปเดียว"); await sameSnap(s0, [f.d], "R-3");
  });
  await st2("R-4", "ทางเรือทิ้ง x.<ref เสริมจริง>=1 และ z=<ref โซนจริง>: quote ยอด 6,940,000 เท่าไม่ส่ง · ถือด้วย seen 6,940,000 ได้ (ถ้าส่งต่อบริการยอดจะเพิ่ม ⇒ PRICE_CHANGED)", async () => { // ORACLE-EDIT L1.5a1b r1
    const f = await lafx(); const p = await fixt("สินค้าเรือ R-4", () => mkProd(f.v, { status: "ACTIVE" })); const dep = await fixt("รอบ R-4", () => mkBerthDep(f.v, p, laDate())); LA_DEPS.push(dep);
    const xid = rid("xo"), zid = rid("zn");
    await fixt("เสริม/โซนจริง", async () => {
      await insertRow(pool, "TripExtra", { id: xid, tenantId: tA, unitId: uA, productId: p.id, kind: "EQUIPMENT", basis: "PER_PAX", mandatory: false, priceMinor: 50_000, currency: "THB", commissionable: false, discountable: false, passThrough: false, taxKind: "NONE", name: JSON.stringify({ th: "อุปกรณ์", en: "Gear" }), active: true, updatedAt: nowD() });
      await insertRow(pool, "TripPickupZone", { id: zid, tenantId: tA, unitId: uA, name: "โซนทดสอบ R-4", pickupOffsetMin: 0, surchargeSatang: 30_000, updatedAt: nowD() });
    });
    const xr = String(pfn(TPUB, "bookPublicRef", TPI.err)(SECRET, tA, "extra", xid)), zr = String(pfn(TPUB, "bookPublicRef", TPI.err)(SECRET, tA, "zone", zid));
    const refs = await crefs(dep, ["D1"]); const xz = { [`x.${xr}`]: "1", z: zr };
    const qa = await laQuote({ slug: p.slug, dep, refs }); const qb = await laQuote({ slug: p.slug, dep, query: { d: await depDate(dep), t: slotT(tA, dep), c: refs.join(","), "n.ADULT": "2", ...xz } });
    okR(qa, "quote ไม่ส่ง"); okR(qb, "quote ส่ง x/z"); eq([R(qa.summary).totalSatang, R(qb.summary).totalSatang], [IMG03.payable, IMG03.payable], "ยอด");
    okHold(await laHold({ slug: p.slug, dep, refs, extra: xz }), "ถือด้วย x/z"); await binv(dep, "R-4");
  });
  await st2("R-5", "การจองเรือหมดเวลา: vm.expired.full === null · rehold.href หน้าเรือ (l/) · Q6: การจองที่จบแล้ว ⇒ manage.block ENDED (ไม่ใช่ CONTACT_SHOP)", async () => { // ORACLE-EDIT L1.5a1b r1
    await payProfile(); const b = await laBooked(); sweepOk(await sweep(at(30 * MIN)), "กวาด");
    const r = await pRes(b.token, at(31 * MIN)); okR(r, "openBookReservation"); const vm = R(r.vm); const ex = R(vm.expired);
    eq([vm.state, "full" in ex, ex.full === null, String(R(ex.rehold).href ?? "").startsWith(`/book/${SA}/l/`)], ["EXPIRED", true, true, true], "expired");
    eq([R(vm.manage).cancel ?? null, R(vm.manage).block ?? null], [null, "ENDED"], "manage ENDED"); await binv(b.d, "R-5");
  });
  await st2("R-6", "Q6 ลำดับเหตุ: การจองเรือ HOLD ที่มีคำขอคืน QUOTED ⇒ verifyBookSelf NOT_ALLOWED block REFUND_IN_PROGRESS (ไม่ใช่ CONTACT_SHOP) · ไม่มีคำขอเพิ่ม · selfManageVMOf LIVEABOARD: คำขอเปิด/จบแล้ว ⇒ block เดิม · เปิดได้ ⇒ CONTACT_SHOP", async () => { // ORACLE-EDIT L1.5a1b r1
    await payProfile(); const b = await laBooked();
    await fixt("คำขอคืน QUOTED ของร้าน", () => insertRow(pool, "TripRefundRequest", { id: rid("rq"), tenantId: tA, unitId: uA, bookingId: b.id, by: "STAFF", reasonKind: "CUSTOMER", deductions: [], status: "QUOTED", computed: {}, choice: "MONEY", amountSatang: 0, updatedAt: nowD() }));
    const smv = pfn(TSCI.mod, "selfManageVMOf", TSCI.err);
    const base = { status: "PAID", startsAt: "2027-07-20T01:00:00.000Z", now: NOW.toISOString(), holdExpiresAt: null, paidSatang: 100, productType: "LIVEABOARD" };
    const facts = (refund: Rec | null) => ({ channel: "WEB", collectMode: "SHOP", agentAccountId: null, refund });
    const mv = (o: Rec) => { const x = R(smv({ ...base, ...o })); return [x.cancel ?? null, x.block ?? null]; };
    eq([mv({ facts: facts({ status: "QUOTED", amountSatang: 0, by: "STAFF" }) }), mv({ status: "CANCELLED", facts: facts(null) }), mv({ facts: facts(null) })], [[null, "REFUND_IN_PROGRESS"], [null, "ENDED"], [null, "CONTACT_SHOP"]], "selfManageVMOf");
    const v = await verify(b.token, at(2 * MIN), true); eq([v.ok, v.code, v.block], [false, "NOT_ALLOWED", "REFUND_IN_PROGRESS"], `verify ${fmt(v)}`);
    eq(await n1(`SELECT count(*)::int AS n FROM "TripRefundRequest" WHERE "bookingId" = $1`, [b.id]), 1, "คำขอ"); await binv(b.d, "R-6");
  });
  groupLine("R"); // ORACLE-EDIT L1.5a1b r1

  // ═══════════════ D ข้อมูล/id ภายในของผลสาธารณะ ═══════════════
  section("D", "ผลของทางเรือทุกครั้งที่ชุดนี้เรียก: ไม่มี id ภายใน · ไม่มีคีย์ต้องห้าม · คีย์ผลไม่สำเร็จในสัญญา");
  const FORBID = ["extraId", "ruleId", "impacts", "unitIds", "holdId", "holdIds", "bookingId", "basketId", "cabinId", "cabinIds", "wholeCabinIds", "departureId", "tenantId", "unitId", "productId", "vesselId", "shareSex", "allowedSex", "berthSex", "sex", "nBeds", "nPax", "heldUntil", "quote", "details", "status"];
  const keysDeep = (v: unknown, out = new Set<string>()): Set<string> => { if (Array.isArray(v)) v.forEach((x) => keysDeep(x, out)); else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { out.add(k); keysDeep(x, out); } return out; };
  await st2("D-1", "ผลทางเรือ (startBookHold · quoteBookSelection · checkout · confirm · release · หน้าการจอง · ยกเลิกเอง) ไม่มี id ภายในของร้านทดสอบ (ร้าน/หน่วย/สินค้า/รอบ/เคบิน/เตียง/hold/ตะกร้า/การจอง) ในค่าใด ๆ", async () => {
    const laRs = PLAT.filter((x) => x.la); ok(laRs.length >= 40, `เรียกทางเรือ ${laRs.length} ครั้ง (น้อยเกิน)`);
    const idsAll = new Set<string>([tA, tB, uA, uB]);
    for (const t of ["TripDeparture", "VesselCabin", "VesselBerth", "TripUnit", "TripProduct", "Vessel", "TripHold", "SellBasket", "TripBooking", "TripPaxType", "TripExtra", "TripOption", "VesselCabinType"]) for (const r of await q<{ id: string }>(`SELECT id FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [[tA, tB]])) idsAll.add(String(r.id));
    const bad: string[] = [];
    for (const x of laRs) { const s = JSON.stringify(x.r); for (const id of idsAll) if (id.length >= 10 && s.includes(id)) { bad.push(`${x.name}:${id.slice(0, 12)}`); break; } }
    eq([...new Set(bad)].slice(0, 6), [], "id ภายใน");
  });
  await st2("D-2", "ผลทางเรือ: ไม่มีคีย์ต้องห้าม (extraId ruleId impacts unitIds holdId bookingId cabinId departureId tenantId productId sex/shareSex/allowedSex nBeds nPax heldUntil quote details status) ที่ระดับบนของผลไม่สำเร็จ และไม่มี extraId/ruleId/impacts/เพศ ที่ใดในผล · ไม่มี THROW", async () => {
    const laRs = PLAT.filter((x) => x.la); const bad: string[] = [];
    for (const x of laRs) {
      if (x.r.ok === "THROW") bad.push(`${x.name}:THROW`);
      if (x.r.ok === false) for (const k of Object.keys(x.r)) if (FORBID.includes(k)) bad.push(`${x.name}:${k}`);
      const ks = keysDeep(x.r); for (const k of ["extraId", "ruleId", "impacts", "shareSex", "allowedSex", "berthSex", "sex", "nBeds", "nPax"]) if (ks.has(k)) bad.push(`${x.name}:${k}`);
    }
    eq([...new Set(bad)].slice(0, 8), [], "คีย์ต้องห้าม");
  });
  groupLine("D");

  // ═══════════════ I ข้อคงที่ ═══════════════
  section("I", "ข้อคงที่ I-1…I-6 ของทุกรอบเตียงที่ชุดนี้ใช้ (หลังทุกกลุ่มที่เขียนฐาน)");
  await st("I-1", "binv ทุกรอบเตียงของชุด (ตัวช่วยเดียวกับ l1.4/l1.5a1a)", async () => {
    const bad: string[] = []; for (const d of [...new Set(LA_DEPS)]) { const b = await invOf(d); if (b.length) bad.push(`${d.slice(-6)}: ${b[0]}`); }
    eq(bad.slice(0, 4), [], "ข้อคงที่");
  });
  groupLine("I");

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย: เครือข่าย · ลบร้านชั่วคราว");
  await st("Z-1", "[net] ไม่มีการยิงเครือข่ายออก · ไม่มี 40P01", () => { eq([NET, DEAD], [[], []], "กับดัก/40P01"); });
  await st("Z-2", "[db] ลบร้านชั่วคราว + ถัง ⇒ ไม่เหลือร้าน/Vessel*/TripUnit/TripDeparture/ผู้ใช้/ถังของชุด", async () => {
    const tids = [...tenantIds]; await cleanupTenants(tids); await cleanupGlobal(); await cleanupBuckets(BUCKET_IDS, CKS);
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    if (DBOK) for (const t of ["Vessel", "VesselBerth", "TripUnit", "TripDeparture", "TripHold", "TripBooking", "SellBasket"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]), 0, `${t} ค้าง`);
    eq(await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), 0, "ผู้ใช้ค้าง");
    eq(await n1(`SELECT count(*)::int AS n FROM "ChatRateBucket" WHERE key LIKE ANY($1::text[])`, [tids.map((t) => `%${t}%`)]), 0, "ถังค้าง");
    tenantIds.length = 0;
  });
  groupLine("Z");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { const tids = [...tenantIds]; if (tids.length) await cleanupTenants(tids); await cleanupGlobal(); await cleanupBuckets(BUCKET_IDS, USED_CKS); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await qcPrisma.$disconnect().catch(() => undefined);
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+b?$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (PREPASS.length) INFO.push(`PREPASS (st2 ที่ผลบนฐานตรงแล้ว · นับเป็น NOTBUILT จนมี public-booking.findPublicLiveaboard): ${PREPASS.join(" ")}`);
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.5 a1b · ชั้น platform ของหน้าจองลูกค้าเรือ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
