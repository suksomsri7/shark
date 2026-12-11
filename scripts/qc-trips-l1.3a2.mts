// QC — TRIPS L1.3 รอบ a2 · ราคาเคบิน × ประเภทคน × ฤดูกาล/รายรอบ (setPrice + ตัวเลือกราคา pricing-core) · applyCabinBasePrices · ค่าบังคับ + เงินเก็บแทนเป็นบาทบนสินค้าสกุลอื่น
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.3.md §3 (:50–:63) · §4 P1–P5 · "มติผู้คุม รอบ 1" (ชนะ: M2 M3 M4 · m3 m7 · OQ8 OQ10 · ข้อ 8 previewCabinPrices/priceGaps = รอบ b ไม่อยู่ที่นี่)
//   CC F.1 (ลำดับราคา "ตัวท้ายชนะ" RETAIL → SEASON → DEPARTURE) · แบบตัวช่วย/อินพุตบริสุทธิ์จาก qc-trips-t0.5 (คัดลอก ไม่ import)
// กลุ่ม: PC ตัวควบคุม + "ค่าก่อนใบ" (ลายนิ้วมือ/ผลคิดราคาของสินค้าไม่ผูกเรือ ตรึงเป็น sha256 จากโค้ดก่อน a2) · Q ตัวเลือกราคาเคบิน (บริสุทธิ์ · M2 M3)
//        S setPrice เคบิน (ฐานจริง) · B applyCabinBasePrices (m7) · F ค่าบังคับ/สกุล (M4 m3 OQ10) · X พร้อมกัน (สองการเชื่อมต่อจริง + ผู้รอล็อก) · T แยกร้าน/สิทธิ์ · E ปิดท้าย
// ของที่ยังไม่มี ⇒ "ยังไม่สร้าง" (NOTBUILT): ข้อ st2 แดงแบบยังไม่สร้างจนกว่า a2 เริ่ม (tripPricingInputSchema มีคีย์ cabinTypeId หรือมีไฟล์ liveaboard/trip-prices.ts) — หลังนั้นผิด = FAIL
// 🔴 "ค่าก่อนใบ" (PC-2 PC-3): sha256 ของข้อความลายนิ้วมือ (priceFingerprint) และของผลคิดราคา (canon) ของ 10 ใบเสนอแบบไม่มีเคบิน — วัดบนโค้ด 0fe614e15 (ก่อน a2) แล้วตรึงในไฟล์นี้
//    หลังมีโค้ด a2 ต้องเท่าเดิมทุกไบต์ (M2) — เปลี่ยนค่าตรึงได้เฉพาะ ORACLE-EDIT ของผู้คุม
// 🔴 ไม่แตะเรือ seed ร่วม (MV-AE) · ร้าน/เรือ/สินค้าชั่วคราว slug `trips-l13a2-*` ลบใน finally (Vessel* ผ่านทางหนี GUC) · ไม่ยิงเครือข่าย · ไม่อ่าน .env · ไม่แตะ _prisma_migrations
// รอบ r1 (ตรวจซ้ำหลังโค้ด 9a615c79f · มติรอบ 3): B-6/B-7 คาดจำนวนจากประเภทใช้ร่วมที่มีจริงในหน่วย · F-9 อ่านบรรทัดรูปตะกร้า (kind + amount.satang) · X-1 ย้ายไปเรือที่ไม่มีรหัสซ้ำ · X-4 พลิกเป็นด่าน (CABIN_TYPE_IN_USE ทั้งสองลำดับ)
//        +PC-8 ใบเสนอ "หลังใบ" อีก 6 แบบ (ตรึงค่าหลังใบ 9a615c79f) · +Q-21 cabinTypeId null · +S-8 สินค้าไม่มีจริง NOT_FOUND · +F-11…F-15 เงินเก็บแทน (อัตราเปลี่ยน · Σ ปัดเศษ · คอมฯ · W05 · แถว M4 เดิม)
// รอบ r2 (หลังรอบแก้เดียว bfd2441a0 · มติผู้คุม): applyCabinBasePrices สร้างเฉพาะ (ก) ประเภทเฉพาะเรือของเรือสินค้า (ข) ประเภทใช้ร่วมที่เคบินในผัง DRAFT/PUBLISHED ของเรือใช้อยู่ · อื่น ⇒ skipped NOT_ON_VESSEL
//        B-1 B-6 B-7 พลิกตามมติ · +B-8 B-9 B-10 · MJ-1 ค่าบังคับต่อลำต่อคืนระดับหน่วย + setExtraActive (+F-16…F-19)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.3a2.mts
//
// ═══════════════ สัญญาชื่อ (SN) · OC-n = ใบไม่ชัด ผู้เขียนข้อสอบเลือกค่าที่ปลอดภัยที่สุด ═══════════════
// SN-1 pricing-core.ts: tripPricingInputSchema เพิ่มคีย์บนสุด `cabinTypeId: ID.optional()` (ไม่ส่ง = ไม่มีคีย์ · M2 · ค่า null ⇒ ผู้สร้างเลือกรับ/ปฏิเสธได้ แต่ห้ามเปลี่ยนผล · OC-1)
//      resolveTripPrice: มี cabinTypeId ⇒ ใช้เฉพาะแถวราคาที่ `cabinTypeId` = ค่านั้น ทุกระดับ (RETAIL/SEASON/DEPARTURE) ไม่ตกไปแถวไม่ระบุเคบิน (M3) · ไม่มีแถว ⇒ {ok:false, code "VALIDATION", details.reason "PRICE_MISSING"}
//      ในระดับเดียวกัน: ประเภทคนตรง > เด็ก % (T28) จากแถว ADULT ของเคบินเดียวกัน (note CHILD_PCT) > แถวเคบินไม่ระบุประเภทคน · ลำดับระดับ "ตัวท้ายชนะ" เดิม · priceSource/trace refId = แถวที่ใช้
//      ไม่มี cabinTypeId ⇒ ผลเดิมทุกบิต (แถวที่มี cabinTypeId ไม่ถูกใช้ — เดิม)
//      priceFingerprint: ใส่มิติเคบินเฉพาะเมื่อมีค่า (เคบินต่าง ⇒ ข้อความต่าง แม้ยอดเท่ากัน) · ไม่มีเคบิน ⇒ ข้อความเดิมทุกไบต์ (M2)
// SN-2 prices.ts setPrice (SellCtx เดิม · อินพุตเดิม): cabinTypeId บนสินค้าไม่ผูกเรือ ⇒ VALIDATION reason CABIN_NOT_AVAILABLE (เดิม) · สินค้าผูกเรือ:
//      ประเภทของหน่วยเดียวกัน (ร้าน/หน่วยอื่น/ไม่มี ⇒ NOT_FOUND) · ARCHIVED ⇒ VALIDATION reason CABIN_TYPE_ARCHIVED · เฉพาะเรือลำอื่น ⇒ VALIDATION reason CABIN_TYPE_OTHER_VESSEL
//      ใช้ร่วม (vesselId null) หรือของเรือสินค้า ⇒ ok · สกุล = สกุลสินค้า (เดิม · CURRENCY_NOT_ALLOWED) · ประเภทอ่าน FOR SHARE หลังด่านสินค้า (vesselId ของสินค้าอ่านใต้ล็อกสินค้า)
// SN-3 «liveaboard/trip-prices.ts» applyCabinBasePrices(ctx {tenantId, actorUserId}, input {unitId, productId, seasonId?: string|null}, opts?) สิทธิ์ trips.price.edit (OC-2: ctx แบบไฟล์ liveaboard)
//      ⇒ {ok:true, created: [{cabinTypeId, priceId}], skipped: [{cabinTypeId, reason: "NO_BASE_PRICE"|"CURRENCY_MISMATCH"|"EXISTS"}]} | {ok:false, code, message}
//      ประเภท = ACTIVE ที่ใช้กับเรือของสินค้าได้ (ใช้ร่วม + ของเรือนั้น) · แถวที่สร้าง {cabinTypeId, paxTypeId null, seasonId, departureId null, optionId null, weekdayMask null, bookFrom null, travelFrom null} amount = basePriceMinor
//      m7: เคบินที่มีแถวของเคบินนั้นในระดับเดียวกันแล้ว (ประเภทคนใดก็ได้) ⇒ EXISTS ไม่ทับ · สินค้าไม่ผูกเรือ ⇒ BAD_STATE (OC-3) · ฤดูของร้าน/หน่วยอื่น ⇒ NOT_FOUND · facade trips ส่งออกชื่อเดียวกัน
// SN-4 products.ts: createExtra/updateExtra สินค้า LIVEABOARD + mandatory + basis PER_BOAT_NIGHT ⇒ ok:false (BOAT_NIGHT_PER_BOOKING · M4 · Fail ของ products ไม่มี details ⇒ ตรวจว่าล้ม + ไม่เขียน · OC-4)
//      สินค้า LIVEABOARD สกุล ≠ THB: รายการเสริมของสินค้าสกุล THB ได้เฉพาะ passThrough true (อื่น ⇒ CURRENCY_MISMATCH เดิม) · updateExtra ปิด passThrough บนรายการ THB ⇒ CURRENCY_MISMATCH (m3)
//      updateProduct เปลี่ยนสกุลสินค้า: รายการเสริมเก็บแทน THB คงสกุล THB · รายการอื่นตามสกุลใหม่ (เดิม)
// SN-5 ตัวเลือกราคา: รายการเสริมของสินค้า THB + passThrough บนใบสกุลอื่น (LIVEABOARD) ⇒ คิดแบบ FX_FROM_THB เดียวกับรายการเสริมระดับหน่วย (OQ10 · ไม่มีสูตรเงินใหม่):
//      unitMinor = satangToMinor(บาท, อัตรา) · thbUnitSatang = บาทต่อหน่วย · amountSatang = thbUnitSatang × qty · ไม่ลด/ไม่คิดคอมฯ · trace note FX_FROM_THB
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes, createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import * as FX from "./trips-fixture.mjs";

const LABEL = "qc-trips-l1.3a2";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 400); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `l13b${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l13a2-";
const EMAIL_PREFIX = "trips-l13a2-";
const pgCode = (e: unknown): string => (asRec(e) && "code" in (e as Rec) ? String((e as Rec).code) : "");
const sorted = (xs: string[]) => [...xs].sort();
/** canon คงที่ (เรียงคีย์) สำหรับ hash ผลคิดราคา */
const canon = (v: unknown): string => {
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
  const o = v as Rec; return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(o[k])}`).join(",")}}`;
};
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${errMsg(e)}`); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${errMsg(e)}`); });
let BUILT = false;
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, a: boolean) => {
  const u0 = UNHANDLED.length;
  try {
    await fn(); await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof NotBuilt || (a && !BUILT) ? "NOTBUILT" : "FAIL", why);
  }
};
const st = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, false);
const st2 = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, true);
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const withTimeout = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: เกิน ${ms / 1000} วิ`)), ms); })]); } finally { if (t) clearTimeout(t); }
};

// ═══════════════ กับดักเครือข่าย ═══════════════
const NET: string[] = [];
const ALLOW = new Set<string>(["localhost", "127.0.0.1", "::1"]);
for (const k of ["DATABASE_URL", "DIRECT_URL"]) { try { const h = new URL(String(process.env[k] ?? "")).hostname.toLowerCase(); if (h) ALLOW.add(h); } catch { /* */ } }
{
  const G = globalThis as unknown as Rec;
  G.fetch = async (input: unknown) => { NET.push(`fetch:${String(asRec(input)?.url ?? input).slice(0, 80)}`); throw new Error("qc-trap: fetch ถูกบล็อก"); };
  const D = dnsDefault as unknown as Rec; const origLookup = D.lookup as AnyFn;
  D.lookup = function (this: unknown, host: unknown, ...rest: unknown[]) {
    if (typeof host === "string" && ALLOW.has(host.toLowerCase())) return origLookup.call(this, host, ...rest);
    NET.push(`dns.lookup:${String(host)}`); const cb = rest[rest.length - 1];
    if (typeof cb === "function") process.nextTick(() => (cb as AnyFn)(Object.assign(new Error("qc-trap ENOTFOUND"), { code: "ENOTFOUND" })));
    return undefined;
  };
}

// ═══════════════ อินพุตบริสุทธิ์ (แบบ qc-trips-t0.5 · คัดลอก) ═══════════════
const R5 = FX.PRODUCT_RACHA as unknown as Rec & { adultSatang: number; childPriceBp: number; parkAdultSatang: number; parkChildSatang: number; childAge: { min: number; max: number } };
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const LADDER = [{ fromDaysBefore: 30, refundPct: 100 }, { fromDaysBefore: 0, refundPct: 0 }];
const POLICY = (o: Rec = {}): Rec => ({
  "trips.general.currencies": ["THB", "USD"], "trips.fx.rateSource": "BOT_REF", "trips.fx.rates": [{ currency: "USD", rateMicros: 35_500_000 }],
  "trips.pay.depositPct": 100, "trips.pay.depositBase": "TRIP_ONLY", "trips.pay.balanceDueDaysBefore": null, "trips.pay.overdueAction": "NOTIFY_SHOP", "trips.pay.overdueGraceHours": 24,
  "trips.cancel.ladder": LADDER, "trips.cancel.shopCancelRefund": { EXTERNAL: 100, MIN_NOT_MET: 100, SHOP_FAULT: 100 }, "trips.cancel.shopCancelOptions": { options: ["MOVE_DATE", "REFUND_100"], autoRefundAfterDays: 2 },
  "trips.cancel.refundForm": "MONEY", "trips.cancel.deductions": { categories: ["VISA", "AIR_DEPOSIT", "OTHER_NECESSARY"], evidenceRequired: true }, "trips.cancel.nameChangeFree": true, "trips.cancel.changeDateFee": null,
  "trips.cancel.creditBonusPct": 10, "trips.cancel.creditValidityMonths": 12, "trips.cancel.moveFreeWithinDays": 90,
  "trips.pax.childAgeBand": { infantBelow: 4, childFrom: 4, childTo: 11 }, "trips.pax.childPricePct": 70,
  "trips.tax.vatRegistered": { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 }, "trips.tax.priceIncludesVat": true, "trips.tax.vatRate": { mode: "STANDARD", rateBp: 700 },
  "trips.tax.invoiceOnEachPayment": true, "trips.tax.invoiceForm": { direct: "SHORT_UPGRADE_ON_REQUEST", viaAgent: "FULL_ONLY" }, "trips.tax.cancelFeeVat": "DAMAGES_NO_VAT_NO_WHT",
  "trips.tax.forfeitAfterInvoice": "NO_AUTO_CREDIT_NOTE", "trips.tax.refundCreditNote": true, "trips.tax.corporateCustomerWht": { enabled: true, rateBp: 300 },
  "trips.consumer.withdraw7Days": false,
  "trips.line.defaults": { PARK_FEE: { passThrough: true, commissionPct: 0, discountable: false }, PORT_FEE: { passThrough: false, commissionPct: 0, discountable: false }, FUEL: { passThrough: false, commissionPct: 0, discountable: false }, EQUIPMENT: { passThrough: false, commissionPct: 50, discountable: true }, NITROX: { passThrough: false, commissionPct: 50, discountable: true }, TRANSFER: { passThrough: false, commissionPct: 100, discountable: true }, COURSE: { passThrough: false, commissionPct: 100, discountable: true }, INSURANCE: { passThrough: false, commissionPct: 100, discountable: true }, OTHER: { passThrough: false, commissionPct: 100, discountable: true } },
  "trips.parkFee.table": { confirmedAt: null, groups: [], diveSatangPerPaxDay: 20_000, mooring: { upTo20Satang: 100_000, from21Satang: 200_000 }, shopRates: [] },
  "trips.parkFee.ageBands": { freeBelow: 3, childFrom: 3, childTo: 14, adultFrom: 15, thaiSeniorFreeFrom: 60, childByHeightCm: 140 }, "trips.parkFee.exemptFlags": ["MONK"], "trips.parkFee.countMode": "PER_ENTRY",
  "trips.price.manualOverrideApprovalPct": 10, "trips.price.costWarnMarginPct": 0, "trips.sell.holdMinutes": 15,
  ...o,
});
const PAXT = [{ id: "pt_A", code: "ADULT", countsCapacity: true, active: true }, { id: "pt_C", code: "CHILD", countsCapacity: true, active: true }, { id: "pt_I", code: "INFANT", countsCapacity: false, active: true }];
const X_PARK = { id: "x_park", kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 60_000, paxPrices: { ADULT: 60_000, CHILD: 30_000 }, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", label: "ค่าอุทยาน" };
const X_CAM = { id: "x_cam", kind: "EQUIPMENT", basis: "PER_BOOKING", mandatory: false, priceMinor: 50_000, paxPrices: null, currency: "THB", commissionable: true, discountable: true, passThrough: false, taxKind: "VAT7", label: "กล้อง" };
type PriceO = { id?: string; paxTypeId?: string | null; cabinTypeId?: string | null; seasonId?: string | null; departureId?: string | null; optionId?: string | null; amount: number; currency?: string; weekdayMask?: number | null; travelFrom?: string | null; travelTo?: string | null; priority?: number };
let pidSeq = 0;
const price = (o: PriceO) => ({ id: o.id ?? `pr_${++pidSeq}`, optionId: o.optionId ?? null, paxTypeId: o.paxTypeId === undefined ? "pt_A" : o.paxTypeId, cabinTypeId: o.cabinTypeId ?? null, seasonId: o.seasonId ?? null, departureId: o.departureId ?? null,
  currency: o.currency ?? "THB", amountMinor: o.amount, weekdayMask: o.weekdayMask ?? null, bookFrom: null, bookTo: null, travelFrom: o.travelFrom ?? null, travelTo: o.travelTo ?? null, priority: o.priority ?? 0 });
const season = (id: string, from: string, to: string, priority = 0) => ({ id, dateStart: from, dateEnd: to, priority, status: "ACTIVE" });
const rule = (id: string, params: Rec, o: Rec = {}) => ({ id, productId: null, kind: String(params.kind), params, dateFrom: null, dateTo: null, bookFrom: null, bookTo: null, priority: 0, active: true, usedCount: 0, ...o });
const agencyIn = (): Rec => ({
  agentAccountId: "ag_qc", agentTierId: "tier_B", vatRegistered: false,
  tier: { refId: "tier_B", mode: "COMMISSION_PCT", rateBp: 1500, fixedSatang: null, unitMinorByPaxCode: null, minSellMinor: null, markupCapBp: null }, contract: null,
  terms: { collector: "AGENT_COLLECTS", sellerOfRecord: "SHOP_PRINCIPAL", vatMode: "NONE", vatRateBp: 700, wht: { applies: true, mode: "RATE", rateBp: 300, eWht: false, grossUp: true, minPerContractSatang: 100_000, continuous: "EVERY_PAYMENT", remitter: "SHOP", payerType: "JURISTIC", payeeType: "THAI_JURISTIC" },
    discountFromCommission: { enabled: false, capPct: 50 }, earnedAt: "AFTER_TRAVEL", clawbackOnCancel: true, actualSaleSatang: null },
  policySnapshot: null,
});
type MkO = { date?: string; adults?: number; children?: number; infants?: number; camera?: number; extras?: Rec[]; prices?: Rec[]; seasons?: Rec[]; rules?: Rec[]; promoCode?: string | null; agency?: Rec | null; policy?: Rec; channel?: string; actor?: string;
  productType?: string; currency?: string; productCurrency?: string; depId?: string; days?: number; nights?: number; pickup?: Rec | null; cabin?: string | null; optionId?: string };
const mk = (o: MkO = {}): Rec => {
  const date = o.date ?? "2027-05-10";
  const pax = [{ paxTypeId: "pt_A", qty: o.adults ?? 2 }, { paxTypeId: "pt_C", qty: o.children ?? 0 }, { paxTypeId: "pt_I", qty: o.infants ?? 0 }].filter((p) => p.qty > 0);
  const inp: Rec = {
    now: BKK("2027-03-01", "10:00").toISOString(), tz: "Asia/Bangkok", unitId: "u_qc", channel: o.channel ?? "WEB", actor: o.actor ?? "PUBLIC", currency: o.currency ?? "THB",
    product: { id: "p_qc", productType: o.productType ?? "TOUR", currency: o.productCurrency ?? o.currency ?? "THB" },
    departure: { id: o.depId ?? `d_${date}`, localDate: date, startsAt: BKK(date, "08:00").toISOString(), optionId: o.optionId ?? "o_join", capacity: 60, sold: 0, held: 0, reserved: 0, minPax: null, days: o.days ?? 1, nights: o.nights ?? 0, costSatang: 0, deckPlanVersionId: null },
    paxTypes: PAXT, pax, extras: o.extras ?? [X_PARK, X_CAM], requestedExtras: (o.camera ?? 0) > 0 ? [{ extraId: "x_cam", qty: o.camera }] : [], pickup: o.pickup ?? null,
    prices: o.prices ?? [price({ id: "pr_retail_A", amount: 350_000 })], seasons: o.seasons ?? [], rules: o.rules ?? [], promoCode: o.promoCode ?? null, promoProviders: [],
    agency: o.agency ?? null, agentDiscountSatang: 0, overrides: [], overrideGrant: { canOverride: false, approvals: [] }, policy: POLICY(o.policy ?? {}),
  };
  if (o.cabin !== undefined && o.cabin !== null) inp.cabinTypeId = o.cabin;
  return inp;
};
/** 10 ใบเสนอ "ไม่มีเคบิน" ของค่าก่อนใบ (สินค้าไม่ผูกเรือ) */
const SEAS = [season("s_main", "2027-05-01", "2027-10-31", 0), season("s_ny", "2027-12-20", "2028-01-05", 10)];
const BASELINE: [string, MkO][] = [
  ["ฐาน 2 ผู้ใหญ่", {}],
  ["ฤดู", { prices: [price({ id: "b_r", amount: 350_000 }), price({ id: "b_s", seasonId: "s_main", amount: 390_000 })], seasons: SEAS }],
  ["รายรอบ", { depId: "d_x", prices: [price({ id: "b_r", amount: 350_000 }), price({ id: "b_s", seasonId: "s_main", amount: 390_000 }), price({ id: "b_d", departureId: "d_x", amount: 450_000 })], seasons: SEAS }],
  ["เด็ก %", { adults: 1, children: 1 }],
  ["รายการเสริม", { camera: 1, extras: [X_PARK, X_CAM] }],
  ["โค้ดส่วนลด", { promoCode: "SEA10", rules: [rule("ru_promo", { kind: "PROMO_CODE", code: "SEA10", mode: "PCT", pct: 10 })] }],
  ["สกุลอื่น (LIVEABOARD USD)", { productType: "LIVEABOARD", currency: "USD", extras: [], prices: [price({ id: "b_usd", amount: 90_000, currency: "USD" })], days: 4, nights: 3 }],
  ["เอเจนซี่", { channel: "AGENT_PORTAL", actor: "AGENT", agency: agencyIn() }],
  ["รับส่ง", { pickup: { zoneId: "z1", label: "ป่าตอง", surchargeSatang: 30_000 } }],
  ["รายการเสริมหน่วย THB บนใบ USD", { productType: "LIVEABOARD", currency: "USD", prices: [price({ id: "b_usd", amount: 90_000, currency: "USD" })], extras: [{ ...X_PARK, id: "x_unit", unitLevel: true, paxPrices: { ADULT: 180_000 } }], days: 4, nights: 3 }],
];
/** ค่าก่อนใบ (วัดบน 0fe614e15 · ก่อน a2) — sha256(priceFingerprint) และ sha256(canon(value)) · ใส่จากผลรันรอบแรกของชุดนี้บนโค้ดก่อนใบ */
const PIN_FP: Record<string, string> = {"ฐาน 2 ผู้ใหญ่":"459d2663509f9a7a97cbc70783e1511bf2257364bde2df09a7ecd65cbe8187d2","ฤดู":"2483b1ff827a87ba7af7582e8efc58c93abb19748532030d9910d92b9136fa76","รายรอบ":"cf1dfad54d332b3a4cbd9b13121eac4b49271c6047e00dbdf7f21b049f735462","เด็ก %":"dc939133088a76bcf91142d35b22db7c752f0c81a221d6ffb91227901b2bd6aa","รายการเสริม":"70b53579c63b1d695535a9b08a685bce43c9edb0f3ae79ae9788188d817db727","โค้ดส่วนลด":"fc269503f5d6c5fbb55bac2ba2167e2a5022d51cc3241294736ec13453e5fc5f","สกุลอื่น (LIVEABOARD USD)":"341dc5b14142ce4be4186ae356f5a60b616e20351e9b092f1ee6522dcce5b02f","เอเจนซี่":"72384a7c54923f76d47d5cfcf595326af296686fd884e7573de3ff824f6ebf21","รับส่ง":"a8016f46e59b1b19739a2364783c403879cc8078c34f094e0cc556278c9fbee7","รายการเสริมหน่วย THB บนใบ USD":"ae320810831778975b035c1c6ad089dfc4fd788895ca2247b090f4d294053fdc"};
/** r1: ใบเสนอ "หลังใบ" อีก 6 แบบ — ตรึงค่าหลังใบ (วัดบน 9a615c79f · ห้ามสลับโค้ดไปก่อนใบ ⇒ เทียบก่อนใบไม่ได้ · กันถดถอยของรอบต่อไป) */
const BASELINE2: [string, MkO][] = [
  ["หลายประเภทคน + ทารก", { adults: 2, children: 1, infants: 1, prices: [price({ id: "b2_a", amount: 350_000 }), price({ id: "b2_c", paxTypeId: "pt_C", amount: 200_000 }), price({ id: "b2_i", paxTypeId: "pt_I", amount: 0 })] }],
  ["วันในสัปดาห์ + ช่วงเดินทาง", { prices: [price({ id: "b2_r", amount: 350_000 }), price({ id: "b2_w", weekdayMask: 1 << new Date("2027-05-10T00:00:00Z").getUTCDay(), amount: 330_000 }), price({ id: "b2_t", travelFrom: "2027-05-01", travelTo: "2027-05-31", amount: 320_000, priority: 5 })] }],
  ["ค่าบังคับ PER_PAX_DAY (THB)", { days: 3, nights: 2, extras: [{ id: "x_ppd", kind: "PARK_FEE", basis: "PER_PAX_DAY", mandatory: true, priceMinor: 20_000, paxPrices: null, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", label: "ดำน้ำลึกรายวัน" }] }],
  ["รายการเสริมระดับหน่วย (THB)", { camera: 0, extras: [X_PARK, { ...X_CAM, id: "x_unitcam", unitLevel: true, mandatory: true }] }],
  ["เอเจนซี่ NET", { channel: "AGENT_PORTAL", actor: "AGENT", agency: { ...agencyIn(), tier: { refId: "tier_N", mode: "NET", rateBp: null, fixedSatang: null, unitMinorByPaxCode: { ADULT: 300_000 }, minSellMinor: null, markupCapBp: null } } }],
  ["USD + ค่าอุทยาน THB ของสินค้า (ทางใหม่)", { productType: "LIVEABOARD", currency: "USD", adults: 2, children: 1, prices: [price({ id: "b_usd", amount: 90_000, currency: "USD" }), price({ id: "b_usdc", paxTypeId: "pt_C", amount: 60_000, currency: "USD" })], extras: [{ ...X_PARK, id: "x_pk2", paxPrices: { ADULT: 180_000, CHILD: 90_000 } }], days: 4, nights: 3 }],
];
const PIN2: Record<string, string> = {"หลายประเภทคน + ทารก":"f57a3bec49388612edd1f963ce9324527c606a89954b9f540a5c8b3f99ad7f1f","วันในสัปดาห์ + ช่วงเดินทาง":"1eb14f3657ccab1e3dbae62c4367a922dbf042c0f1d8020f7691b9a43e938ecc","ค่าบังคับ PER_PAX_DAY (THB)":"4886cf981fe0882a981904f9d83776a769aa1584e65433839fd6a88bcddbc298","รายการเสริมระดับหน่วย (THB)":"65ee227ac6cfed22bb5c23d1cac94d26c20b3d269fa1ec63a34f5c30b25133e2","เอเจนซี่ NET":"86a5efe5fe0394cacc8db2a707cefb66b531defb36ecb123c07f43fc5fca0e63","USD + ค่าอุทยาน THB ของสินค้า (ทางใหม่)":"c66cbb712a8e8f197c0942fecd7ccdecd8c2c943042aa735d3d63518c7ab4577"};
const PIN_VAL: Record<string, string> = {"ฐาน 2 ผู้ใหญ่":"e83e2bd0cc25879c1d057b064cfc3b333905d4554948689c7788612b621869d5","ฤดู":"68e18a0f2da281258c4e43cf4d75b98720ccdad5deddb9a598107ca7f52f7034","รายรอบ":"2bae9b0acb64ca09ccb35f5851ed30464ff0c224c72bd226839543cf3a8b9915","เด็ก %":"fb6d4ce1420e01997e1c75a500086df645cd2d938fea4bb37c15c53feb545d04","รายการเสริม":"623ce4255b09983407fd7e0354544de420ca723281c08fb35b52f077f5457fb2","โค้ดส่วนลด":"b255f8bb232dcea3c260e27ed9fb005b6698fb598ed5cd0dc4b26532ebb7e276","สกุลอื่น (LIVEABOARD USD)":"b7a16acf8099a980d8e31a7909cc7644e300eb9d945ea3555697c232ffca15cc","เอเจนซี่":"9e3ce83c41dc4d11a274953143c3314e1567a89c33b0d2500bc38f0b34860429","รับส่ง":"097d0d92190b1bb1abb70a311372cf82ffe2c1fc0bdbc1f44244bbae19d11bdc","รายการเสริมหน่วย THB บนใบ USD":"9783e9a366d4f2afdb6302d961108b4d46bfc8534aac838ecf6a924048ce1ba5"};

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
type Qy = pg.Pool | pg.ClientBase;
const q = async <X extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<X>(sql, params)).rows;
const n1 = async (sql: string, params: unknown[] = []): Promise<number> => Number((await q<{ n: number }>(sql, params))[0]?.n ?? -1);
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => { if (!colCache.has(table) || (colCache.get(table) ?? []).length === 0) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table])); return colCache.get(table) ?? []; };
const tableExists = async (t: string) => (await q<{ r: string | null }>(`SELECT to_regclass($1)::text AS r`, [`"${t}"`]))[0]?.r != null;
const conDef = async (table: string, name: string): Promise<string | null> => (await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0]?.def ?? null;
const literalsOf = (def: string) => [...def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]);
async function insertRow(c: Qy, table: string, row: Rec): Promise<void> {
  const cs = await cols(table); if (cs.length === 0) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...row };
  for (const col of cs) {
    if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue;
    const t = col.data_type;
    if (col.column_name === "id") { v.id = rid("id"); continue; }
    if (t === "text" || t.startsWith("character")) { const d = await conDef(table, `${table}_${col.column_name}_check`); v[col.column_name] = (d && literalsOf(d)[0]) || `qc${hex(3)}`; continue; }
    v[col.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const ty = new Map(cs.map((x) => [x.column_name, x.data_type] as [string, string])); const keys = Object.keys(v);
  await c.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; const t = ty.get(k); if ((t === "jsonb" || t === "json") && x !== null && typeof x !== "string") return JSON.stringify(x); return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
}
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";
const DEL_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"] as const;
const newClient = async (): Promise<pg.Client> => { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); await c.query("SET lock_timeout = '25s'"); await c.query("SET statement_timeout = '60s'"); return c; };
const pidOf = async (c: pg.ClientBase) => Number((await c.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
const waitersOf = async (pid: number) => n1(`WITH RECURSIVE w(p) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.p = ANY(pg_blocking_pids(a.pid)) WHERE a.wait_event_type = 'Lock') SELECT (count(*) - 1)::int AS n FROM w`, [pid]);
const mustWait = async (c: pg.Client, n: number) => { let w = 0; for (let i = 0; i < 80 && w < n; i++) { await sleep(100); w = await waitersOf(await pidOf(c)); } if (w < n) throw new AssertFail(`ตัวขวางมีผู้รอ ${w} < ${n} (คำสั่งไม่ได้รอล็อกจริง)`); };
const blocker = async (sql: string, params: unknown[]) => { const c = await newClient(); await c.query("BEGIN"); await c.query(sql, params); return c; };
const release = async (c: pg.Client) => { await c.query("COMMIT").catch(() => undefined); await c.end().catch(() => undefined); };

// ═══════════════ ล้าง ═══════════════
const tenantIds: string[] = [];
async function cleanupTenants(tids: string[]): Promise<void> {
  if (!tids.length) return;
  const c = await pool.connect();
  try { await c.query("BEGIN"); await c.query(GUC_ON); for (const t of DEL_ORDER) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); await c.query("COMMIT"); }
  catch (e) { await c.query("ROLLBACK").catch(() => undefined); console.log(`  ⚠️ ล้างผัง: ${errMsg(e)}`); } finally { c.release(); }
  const tables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  let pending = [...tables];
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers(): Promise<void> {
  try { const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id); if (!us.length) return; for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}

// ═══════════════ main ═══════════════
let exitCode = 1;
const appMods: Rec[] = [];
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); } await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const TRI = await tryImport("@/lib/modules/trips"), PCI = await tryImport("@/lib/modules/trips/pricing-core"), PRI = await tryImport("@/lib/modules/trips/prices"), PRODI = await tryImport("@/lib/modules/trips/products");
  const F_TP = "src/lib/modules/trips/liveaboard/trip-prices.ts";
  const TPI = existsSync(join(ROOT, F_TP)) ? await tryImport("@/lib/modules/trips/liveaboard/trip-prices") : { mod: null, err: "ไม่มีไฟล์" };
  const VESI = await tryImport("@/lib/modules/trips/liveaboard/vessel"), LVI = await tryImport("@/lib/modules/trips/liveaboard/trips"), DBI = await tryImport("@/lib/core/db"), SETI = await tryImport("@/lib/core/settings");
  if (DBI.mod) appMods.push(DBI.mod);
  const TR = TRI.mod, PC = PCI.mod, PRS = PRI.mod, PROD = PRODI.mod, TP = TPI.mod, VES = VESI.mod;
  const schemaShape = R(R(PC?.tripPricingInputSchema).shape);
  BUILT = "cabinTypeId" in schemaShape || existsSync(join(ROOT, F_TP));
  const DBOK = (await tableExists("Vessel")) && (await tableExists("TripPrice"));
  console.log(`  ℹ️ สถานะ a2: cabinTypeId ในอินพุตตัวเลือกราคา ${"cabinTypeId" in schemaShape ? "มี" : "ไม่มี"} · trip-prices.ts ${existsSync(join(ROOT, F_TP)) ? "มี" : "ไม่มี"}`);
  const nb = (what: string): never => { if (BUILT) throw new AssertFail(`ไม่มี ${what}`); throw new NotBuilt(what); };
  const needDb = () => { if (!DBOK) throw new AssertFail("ไม่มีตาราง Vessel/TripPrice"); };

  // ── ตัวเลือกราคาบริสุทธิ์ ──
  const resolveRaw = (inp: Rec): Rec => { const f = PC?.resolveTripPrice; if (typeof f !== "function") throw new AssertFail("ไม่มี resolveTripPrice"); try { return R((f as AnyFn)(inp)); } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const P = (o: MkO): Rec => { const r = resolveRaw(mk(o)); if (r.ok !== true) throw new AssertFail(`resolveTripPrice: ${fmt(r)}`); return R(r.value); };
  const fpOf = (o: MkO): string => { const inp = mk(o); const v = P(o); const f = PC?.priceFingerprint; if (typeof f !== "function") throw new AssertFail("ไม่มี priceFingerprint"); return String((f as AnyFn)(inp, v)); };
  const items = (v: Rec) => asArr(v.items);
  const item = (v: Rec, ref: string): Rec => { const i = items(v).find((x) => x.itemRef === ref); if (!i) throw new AssertFail(`ไม่มีบรรทัด ${ref} ใน ${fmt(items(v).map((x) => x.itemRef))}`); return i; };
  const refOf = (i: Rec) => { const t = asArr(i.priceTrace); return String(t[t.length - 1]?.refId ?? ""); };
  const needCabin = () => { if (!("cabinTypeId" in schemaShape)) nb("pricing-core: tripPricingInputSchema.cabinTypeId (SN-1)"); };
  const failReason = (r: Rec) => String(R(r.details).reason ?? "");

  // ── ร้าน/ผู้ใช้/ค่าตั้ง ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB");
  let setupErr = ""; const U: Record<string, string> = {};
  const nowD = () => new Date();
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => { const uid = rid(`u${tag}`); await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.3a2 ${tag}`, updatedAt: nowD() }); await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: nowD(), updatedAt: nowD() }); U[tag] = uid; };
  const setS = async (t: string, who: string, changes: Rec[]) => { const f = SETI.mod?.setSettings; if (typeof f !== "function") throw new Error("settings ไม่มี setSettings"); const r = R(await (f as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who] }, { tenantId: t }, changes, { ackLegalWarn: true })); if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`); };
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.3a2 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: nowD() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uB, tB, "b"]] as const) await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: nowD() });
    await mkUser("oa", tA, "OWNER", ["*"], {}); await mkUser("ob", tB, "OWNER", ["*"], {});
    await mkUser("none", tA, "STAFF", [uA], {}); await mkUser("price", tA, "STAFF", [uA], { "trips.price.edit": true }); await mkUser("pedit", tA, "STAFF", [uA], { "trips.product.edit": true });
    await setS(tA, "oa", [{ key: "trips.general.currencies", scope: "UNIT", scopeId: uA, value: ["THB", "USD"] }, { key: "trips.fx.rates", scope: "UNIT", scopeId: uA, value: [{ currency: "USD", rateMicros: 35_500_000 }] },
      { key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: uA, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }]);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { needDb(); if (setupErr) throw new AssertFail(`ตั้งร้านไม่ได้: ${setupErr}`); };
  type Ctx = { tenantId: string; actorUserId: string };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa");
  /** SellCtx ของ prices.ts (STAFF) */
  const SC = (t = tA, u = uA, who = "oa"): Rec => ({ tenantId: t, unitId: u, channel: "COUNTER", actor: { kind: "STAFF", userId: U[who] ?? "x" }, now: BKK("2027-03-01", "10:00"), locale: "th" });

  // ── ฟิกซ์เจอร์: เรือ + ประเภท + สินค้า (SQL ดิบ) ──
  type Ves = { vessel: string; types: Record<string, string> };
  /** เรือ + ประเภทเฉพาะเรือ M/D/S (ราคาฐานตามภาพ 08: ฿38,900 · ฿32,900 · ฿27,900) — ไม่ต้องมีผังสำหรับราคา */
  const mkVes = async (t = tA, u = uA, o: { typeCurrency?: string; noBase?: string[] } = {}): Promise<Ves> => {
    const vessel = rid("ves");
    await insertRow(pool, "Vessel", { id: vessel, tenantId: t, unitId: u, code: `Q${hex(3).toUpperCase()}`.slice(0, 12), name: { th: "เรือทดสอบราคา", en: "QC price" }, status: "ACTIVE", maxGuests: 40, photoFileIds: [], updatedAt: nowD() });
    const types: Record<string, string> = {};
    for (const [k, base] of [["M", 3_890_000], ["D", 3_290_000], ["S", 2_790_000]] as const) { const id = rid(`ty${k}`); await insertRow(pool, "VesselCabinType", { id, tenantId: t, unitId: u, vesselId: vessel, code: k, name: { th: k, en: k }, basePriceMinor: o.noBase?.includes(k) ? null : base, currency: o.noBase?.includes(k) ? null : o.typeCurrency ?? "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: nowD() }); types[k] = id; }
    return { vessel, types };
  };
  const typeUa = async (id: string) => (await q<{ u: string }>(`SELECT to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS u FROM "VesselCabinType" WHERE id = $1`, [id]))[0]?.u ?? "";
  /** r2: เวอร์ชันผังของเรือ (สถานะ DRAFT/PUBLISHED/RETIRED) ที่มีเคบินใช้ประเภทที่ระบุ (1 ดาดฟ้า · เคบินละ 2 เตียง) */
  const pubSqlL = (versionId: string, eff: string) => `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '${eff}', "berthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}'), "sellableBerthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}' AND b.sellable) WHERE id = '${versionId}'`;
  let verSeq = 0;
  const mkPlanWith = async (vesselId: string, typeIds: string[], status: "DRAFT" | "PUBLISHED" | "RETIRED", eff?: string): Promise<{ versionId: string; deckId: string }> => {
    const ver = rid("ver"); const n = 10 + ++verSeq;
    await insertRow(pool, "VesselDeckPlanVersion", { id: ver, tenantId: tA, unitId: uA, vesselId, version: n, status: "DRAFT", updatedAt: nowD() });
    const deck = rid("dk"); await insertRow(pool, "VesselDeck", { id: deck, tenantId: tA, unitId: uA, versionId: ver, name: { th: "ดาดฟ้า", en: "Deck" }, sortOrder: 0, canvas: { mode: "GRID", cols: 12, rows: 4 }, areas: [], updatedAt: nowD() });
    for (const t of typeIds) await addCabin(ver, deck, vesselId, t);
    if (status !== "DRAFT") await pool.query(pubSqlL(ver, eff ?? `2027-0${1 + (verSeq % 8)}-0${1 + (verSeq % 8)}`));
    if (status === "RETIRED") await pool.query(`UPDATE "VesselDeckPlanVersion" SET status = 'RETIRED', "retiredAt" = now() WHERE id = $1`, [ver]);
    return { versionId: ver, deckId: deck };
  };
  let cabSeq = 0;
  const addCabin = async (ver: string, deck: string, vesselId: string, typeId: string) => {
    const ck = rid("ck"), cid = rid("cb"); const so = ++cabSeq;
    await insertRow(pool, "VesselCabinProfile", { id: rid("pf"), tenantId: tA, unitId: uA, vesselId, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
    await insertRow(pool, "VesselCabin", { id: cid, tenantId: tA, unitId: uA, versionId: ver, vesselId, deckId: deck, cabinKey: ck, code: `K${so}`, cabinTypeId: typeId, bedType: "BUNK", sellPerBerth: true, layout: { x: so % 10, y: 0, w: 1, h: 1 }, sortOrder: so, updatedAt: nowD() });
    for (const [i, k] of ["BUNK_LOWER", "BUNK_UPPER"].entries()) await insertRow(pool, "VesselBerth", { id: rid("bt"), tenantId: tA, unitId: uA, versionId: ver, cabinId: cid, berthKey: rid("bk"), code: `b${i}`, sortOrder: i, sortKey: `000|${String(so).padStart(4, "0")}|0${i}`, bedKind: k, sellable: true, updatedAt: nowD() });
  };
  const mkBareVes = async (t = tA, u = uA) => { const vessel = rid("ves"); await insertRow(pool, "Vessel", { id: vessel, tenantId: t, unitId: u, code: `B${hex(3).toUpperCase()}`.slice(0, 12), name: { th: "เรือเปล่า", en: "Bare" }, status: "ACTIVE", maxGuests: 40, photoFileIds: [], updatedAt: nowD() }); return { vessel, types: {} as Record<string, string> }; };
  let typeSeq = 0; // r2: รหัสประเภทเรียงไม่ชนกันในหน่วย (เดิมสุ่ม 1 ไบต์ ⇒ ชน unique ของฟิกซ์เจอร์เอง)
  const mkType = async (o: { vesselId?: string | null; status?: string; t?: string; u?: string; base?: number | null; currency?: string }) => { const id = rid("ty"); await insertRow(pool, "VesselCabinType", { id, tenantId: o.t ?? tA, unitId: o.u ?? uA, vesselId: o.vesselId ?? null, code: `T${(++typeSeq).toString(36).toUpperCase().padStart(3, "0")}`, name: { th: "ประเภท", en: "Type" }, basePriceMinor: o.base === undefined ? 1_000_000 : o.base, currency: o.base === null ? null : o.currency ?? "THB", photoFileIds: [], sortOrder: 0, status: o.status ?? "ACTIVE", updatedAt: nowD() }); return id; };
  type Prod = { id: string; opt: string; pt: Record<string, string>; t: string; u: string };
  const mkProd = async (o: { t?: string; u?: string; type?: string; vesselId?: string | null; currency?: string; status?: string } = {}): Promise<Prod> => {
    const t = o.t ?? tA, u = o.u ?? uA, id = rid("prd"), opt = rid("opt");
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug: `l13a2-${hex(5)}`, productType: o.type ?? "LIVEABOARD", sourceKind: "OWN", status: o.status ?? "DRAFT", title: JSON.stringify({ th: "ทริปราคา", en: "QC" }), body: "{}", currency: o.currency ?? "THB", deepDive: false, crossBorder: false, vesselId: o.vesselId ?? null, updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: 3, sortOrder: 1, active: true, updatedAt: nowD() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD"].entries()) { const x = rid(`pt${code}`); await insertRow(pool, "TripPaxType", { id: x, tenantId: t, unitId: u, productId: id, code, label: JSON.stringify({ th: code }), countsCapacity: true, active: true, sortOrder: i, updatedAt: nowD() }); pt[code] = x; }
    return { id, opt, pt, t, u };
  };
  const pricesOf = async (productId: string) => q<Rec>(`SELECT id, "cabinTypeId" AS c, "paxTypeId" AS p, "seasonId" AS s, "departureId" AS d, "amountMinor" AS a, currency FROM "TripPrice" WHERE "productId" = $1 ORDER BY id`, [productId]);
  const setPrice = async (input: Rec, ctx: Rec = SC()): Promise<Rec> => { const f = PRS?.setPrice; if (typeof f !== "function") throw new AssertFail("prices ไม่มี setPrice"); try { return R(await (f as AnyFn)(ctx, input)); } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const failR = (r: Rec, code: string | string[], what: string, reason?: string) => { const cs = Array.isArray(code) ? code : [code]; if (r.ok !== false || !cs.includes(String(r.code)) || (reason !== undefined && failReason(r) !== reason)) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${cs.join("|")}${reason ? ` reason ${reason}` : ""}`); return r; };
  const okR = (r: Rec, what: string) => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };
  const applyFn = (): AnyFn => { const f = TP?.applyCabinBasePrices ?? TR?.applyCabinBasePrices; if (typeof f !== "function") nb(`${F_TP} → applyCabinBasePrices (SN-3)`); return f as AnyFn; };
  const apply = async (ctx: Ctx, input: Rec): Promise<Rec> => { let r: unknown; try { r = await applyFn()(ctx, input, { now: BKK("2027-03-01", "10:00") }); } catch (e) { throw new AssertFail(`applyCabinBasePrices throw: ${errMsg(e)}`); } const o = asRec(r); if (!o || typeof o.ok !== "boolean") throw new AssertFail(`คืนรูปไม่ใช่ {ok}: ${fmt(r)}`); return o; };
  const createdIds = (r: Rec) => sorted(asArr(r.created).map((x) => String(x.cabinTypeId ?? "")).concat((Array.isArray(r.created) ? r.created : []).filter((x) => typeof x === "string").map(String)).filter(Boolean));
  const skippedOf = (r: Rec) => sorted(asArr(r.skipped).map((x) => `${String(x.cabinTypeId)}:${String(x.reason)}`));
  const prodCall = async (name: string, ctx: Ctx, input: Rec): Promise<Rec> => { const f = PROD?.[name]; if (typeof f !== "function") throw new AssertFail(`products ไม่มี ${name}`); try { return R(await (f as AnyFn)(ctx, input)); } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const extraIn = (p: Prod, o: Rec = {}): Rec => ({ unitId: p.u, productId: p.id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 180_000, name: { th: "ค่าอุทยาน" }, ...o });
  const extraRow = async (id: string) => (await q<Rec>(`SELECT currency, "passThrough" AS pt, mandatory, basis FROM "TripExtra" WHERE id = $1`, [id]))[0] ?? {};
  const extrasOf = async (productId: string) => n1(`SELECT count(*)::int AS n FROM "TripExtra" WHERE "productId" = $1`, [productId]);

  // ═══════════════ PC ตัวควบคุม + ค่าก่อนใบ ═══════════════
  section("PC", "ตัวควบคุม: ค่าก่อนใบ (ลายนิ้วมือ + ผลคิดราคาของสินค้าไม่ผูกเรือ) · CABIN_NOT_AVAILABLE เดิม · รายการเสริม THB ระดับหน่วยบนใบ USD (สูตรอ้างอิง) · ร้าน/ค่าตั้ง");
  await st("PC-1", "ฐาน/โมดูล: ตาราง Vessel*/TripPrice มี · resolveTripPrice priceFingerprint setPrice createExtra updateExtra updateProduct quoteTrips buildTripBookingSnapshot มี · ร้าน/ค่าตั้ง (สกุล THB USD · อัตรา USD) ตั้งได้", () => {
    needSetup(); const miss = [["pricing-core", PC, ["resolveTripPrice", "priceFingerprint"]], ["prices", PRS, ["setPrice"]], ["products", PROD, ["createExtra", "updateExtra", "updateProduct"]], ["trips", TR, ["quoteTrips", "buildTripBookingSnapshot"]]] as const;
    eq(miss.flatMap(([n, m, fs]) => fs.filter((f) => typeof m?.[f] !== "function").map((f) => `${n}.${f}`)), [], "ฟังก์ชันขาด");
  });
  const baseline = (): { fp: Record<string, string>; val: Record<string, string> } => { const fp: Record<string, string> = {}, val: Record<string, string> = {}; for (const [n, o] of BASELINE) { fp[n] = sha(fpOf(o)); val[n] = sha(canon(P(o))); } return { fp, val }; };
  await st("PC-2", "ค่าก่อนใบ (M2): sha256 ของข้อความลายนิ้วมือ 10 ใบเสนอแบบไม่มีเคบิน (ฐาน · ฤดู · รายรอบ · เด็ก % · รายการเสริม · โค้ดส่วนลด · สกุล USD · เอเจนซี่ · รับส่ง · รายการเสริมหน่วย THB บนใบ USD) = ค่าที่ตรึงจากโค้ดก่อนใบทุกไบต์", () => {
    const b = baseline(); if (!Object.keys(PIN_FP).length) { INFO.push(`PC-2 ค่าที่วัดได้ (ใส่ใน PIN_FP): ${JSON.stringify(b.fp)}`); throw new AssertFail("ยังไม่ตรึงค่าก่อนใบ (ผู้เขียนข้อสอบ)"); }
    eq(b.fp, PIN_FP, "ลายนิ้วมือ");
  });
  await st("PC-3", "ค่าก่อนใบ: sha256 ของผลคิดราคาทั้งก้อน (บรรทัด · ยอด · คอมฯ · งวด · ตารางยกเลิก · fx) ของ 10 ใบเสนอเดียวกัน = ค่าที่ตรึง", () => {
    const b = baseline(); if (!Object.keys(PIN_VAL).length) { INFO.push(`PC-3 ค่าที่วัดได้ (ใส่ใน PIN_VAL): ${JSON.stringify(b.val)}`); throw new AssertFail("ยังไม่ตรึงค่าก่อนใบ"); }
    eq(b.val, PIN_VAL, "ผลคิดราคา");
  });
  await st("PC-4", "ไม่ส่งเคบิน + มีแถวราคาที่มี cabinTypeId ปนอยู่ ⇒ แถวเคบินไม่ถูกใช้ · ผลและลายนิ้วมือเท่าใบเสนอ \"ฐาน\" ทุกไบต์", () => {
    const withCab = { prices: [price({ id: "pr_retail_A", amount: 350_000 }), price({ id: "pc_x", cabinTypeId: "ct_D", amount: 999_000 }), price({ id: "pc_y", cabinTypeId: "ct_D", paxTypeId: null, amount: 1 })] };
    eq([sha(fpOf(withCab)), sha(canon(P(withCab)))], [sha(fpOf({})), sha(canon(P({})))], "เท่าฐาน");
  });
  await st2("PC-8", "r1 ใบเสนออีก 6 แบบ (หลายประเภทคน+ทารก · วันในสัปดาห์+ช่วงเดินทาง · PER_PAX_DAY · รายการเสริมระดับหน่วย · เอเจนซี่ NET · USD+อุทยาน THB ของสินค้า) — sha256(ลายนิ้วมือ|ผล) = ค่าที่ตรึงหลังใบ 9a615c79f", () => {
    const got: Record<string, string> = {}; for (const [n, o] of BASELINE2) got[n] = sha(`${fpOf(o)}|${canon(P(o))}`);
    if (!Object.keys(PIN2).length) { INFO.push(`PC-8 ค่าที่วัดได้ (ใส่ใน PIN2): ${JSON.stringify(got)}`); throw new AssertFail("ยังไม่ตรึงค่าหลังใบ"); }
    eq(got, PIN2, "ค่าหลังใบ");
  });
  let BP: Prod | null = null, BV: Ves | null = null, NP: Prod | null = null;
  await st("PC-5", "setPrice บนสินค้าไม่ผูกเรือ (LIVEABOARD · TOUR) ส่ง cabinTypeId ⇒ VALIDATION CABIN_NOT_AVAILABLE (เดิม · ต้องคงหลังใบ) · ไม่มีแถว · ตัวควบคุม: ราคาไม่ระบุเคบิน ⇒ ok", async () => {
    needSetup(); BV = await mkVes(); BP = await mkProd({ vesselId: BV.vessel }); NP = await mkProd();
    const tp = await mkProd({ type: "TOUR" });
    for (const p of [NP, tp]) failR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: BV.types.D, currency: "THB", amountMinor: 1_000_000 }), "VALIDATION", "ไม่ผูกเรือ", "CABIN_NOT_AVAILABLE");
    okR(await setPrice({ productId: NP.id, paxTypeId: NP.pt.ADULT, currency: "THB", amountMinor: 1_000_000 }), "ไม่ระบุเคบิน");
    eq((await pricesOf(NP.id)).map((r) => r.c), [null], "แถว");
  });
  await st("PC-6", "สูตรอ้างอิงเงินเก็บแทน (ของเดิม): รายการเสริมหน่วย THB ฿1,800 บนใบ USD (อัตรา 35.5) ⇒ บรรทัด FX_FROM_THB: thbUnitSatang 180,000 · unitMinor = ปัดครึ่งขึ้น(180,000 × 10⁶ / 35,500,000) = 5,070 · amountSatang = 180,000 × 2 · ไม่ลด · คอมฯ 0", () => {
    const v = P(BASELINE[9]?.[1] ?? {}); const i = item(v, "extra:x_unit:ADULT");
    const B = BigInt; const want = Number((B(180_000) * B(1_000_000) * B(2) + B(35_500_000)) / (B(2) * B(35_500_000))); // half-up ของ satangToMinor (money-math.ts)
    eq([Number(i.amountSatang) / Number(i.qty), i.unitMinor, i.amountSatang, i.discountable, i.commissionBp, asArr(i.priceTrace)[0]?.note], [180_000, want, 360_000, false, 0, "FX_FROM_THB"], "บรรทัด (บาทต่อหน่วย = amountSatang/qty · PricedItem ไม่มีช่อง thbUnitSatang)");
  });
  await st("PC-7", "ตัวควบคุมรายการเสริม: สินค้า LIVEABOARD USD + รายการเสริม THB ไม่เก็บแทน ⇒ CURRENCY_MISMATCH (ต้องคงหลังใบ) · ไม่มีแถว", async () => {
    needSetup(); const p = await mkProd({ currency: "USD" });
    const r = await prodCall("createExtra", OA(), extraIn(p, { kind: "EQUIPMENT", mandatory: false, basis: "PER_BOOKING", currency: "THB", passThrough: false }));
    failR(r, "CURRENCY_MISMATCH", "THB ไม่เก็บแทน"); eq(await extrasOf(p.id), 0, "ไม่มีแถว");
  });
  groupLine("PC");

  // ═══════════════ Q ตัวเลือกราคาเคบิน (บริสุทธิ์) ═══════════════
  section("Q", "resolveTripPrice + priceFingerprint ส่งเคบิน (M2 M3 · ลำดับ RETAIL → SEASON → DEPARTURE · เด็ก % · ลายนิ้วมือ)");
  const CAB = (o: MkO = {}): MkO => ({ productType: "LIVEABOARD", extras: [], days: 4, nights: 3, cabin: "ct_D", ...o });
  const cabRows = { base: price({ id: "c_base", cabinTypeId: "ct_D", amount: 3_290_000 }), seasonAll: price({ id: "x_season", seasonId: "s_main", amount: 4_000_000 }), retailAll: price({ id: "x_retail", amount: 2_000_000 }),
    seasonCab: price({ id: "c_season", cabinTypeId: "ct_D", seasonId: "s_main", amount: 3_590_000 }), depCab: price({ id: "c_dep", cabinTypeId: "ct_D", departureId: "d_x", amount: 3_990_000 }), baseM: price({ id: "c_baseM", cabinTypeId: "ct_M", amount: 3_890_000 }) };
  await st2("Q-1", "M3: ฐานของเคบิน + ฤดูไม่ระบุเคบิน (และปลีกไม่ระบุเคบิน) ⇒ ใช้ราคาเคบิน 32,900 (RETAIL · refId c_base) ไม่ใช่ราคาฤดู/ปลีกรวม", () => {
    needCabin(); const v = P(CAB({ prices: [cabRows.base, cabRows.seasonAll, cabRows.retailAll], seasons: SEAS }));
    const i = item(v, "seat:ADULT"); eq([i.unitMinor, i.priceSource, refOf(i)], [3_290_000, "RETAIL", "c_base"], "ผู้ใหญ่");
  });
  await st2("Q-2", "ฤดูของเคบิน > ฐานของเคบิน (SEASON · c_season 35,900)", () => {
    needCabin(); const i = item(P(CAB({ prices: [cabRows.base, cabRows.seasonCab], seasons: SEAS })), "seat:ADULT"); eq([i.unitMinor, i.priceSource, refOf(i)], [3_590_000, "SEASON", "c_season"], "ผล");
  });
  await st2("Q-3", "รายรอบของเคบิน > ฤดูของเคบิน (DEPARTURE · c_dep 39,900)", () => {
    needCabin(); const i = item(P(CAB({ depId: "d_x", prices: [cabRows.base, cabRows.seasonCab, cabRows.depCab], seasons: SEAS })), "seat:ADULT"); eq([i.unitMinor, i.priceSource, refOf(i)], [3_990_000, "DEPARTURE", "c_dep"], "ผล");
  });
  await st2("Q-4", "M3 นอกฤดู: ฤดูมีแต่แถวไม่ระบุเคบิน ⇒ ไม่ตก ใช้ฐานของเคบิน · รายรอบไม่ระบุเคบินก็ไม่ทับราคาเคบิน", () => {
    needCabin(); const i = item(P(CAB({ depId: "d_x", prices: [cabRows.base, cabRows.seasonAll, price({ id: "x_dep", departureId: "d_x", amount: 5_000_000 })], seasons: SEAS })), "seat:ADULT");
    eq([i.unitMinor, i.priceSource], [3_290_000, "RETAIL"], "ผล");
  });
  await st2("Q-5", "M3: เคบินไม่มีแถวราคาเลย (มีแต่แถวไม่ระบุเคบิน/เคบินอื่น) ⇒ VALIDATION PRICE_MISSING", () => {
    needCabin(); const r = resolveRaw(mk(CAB({ prices: [cabRows.retailAll, cabRows.seasonAll, cabRows.baseM], seasons: SEAS })));
    eq([r.ok, r.code, failReason(r)], [false, "VALIDATION", "PRICE_MISSING"], "ผล");
  });
  await st2("Q-6", "เด็ก % (T28 70%) จากแถว ADULT ของเคบินเดียวกัน ⇒ 23,030 (note CHILD_PCT · refId c_base) — ไม่ใช้แถว ADULT ไม่ระบุเคบิน", () => {
    needCabin(); const i = item(P(CAB({ adults: 1, children: 1, prices: [cabRows.base, cabRows.retailAll] })), "seat:CHILD");
    eq([i.unitMinor, refOf(i), asArr(i.priceTrace).some((t) => t.note === "CHILD_PCT")], [2_303_000, "c_base", true], "เด็ก");
  });
  await st2("Q-7", "ในระดับเดียวกัน: ประเภทคนตรง (เด็กของเคบิน 20,000) > เด็ก % > แถวเคบินไม่ระบุคน · ผู้ใหญ่ใช้แถวไม่ระบุคน (30,000) เมื่อไม่มีแถว ADULT ของเคบิน", () => {
    needCabin(); const rows = [price({ id: "c_any", cabinTypeId: "ct_D", paxTypeId: null, amount: 3_000_000 }), price({ id: "c_child", cabinTypeId: "ct_D", paxTypeId: "pt_C", amount: 2_000_000 })];
    const v = P(CAB({ adults: 1, children: 1, prices: rows })); eq([item(v, "seat:ADULT").unitMinor, item(v, "seat:CHILD").unitMinor, refOf(item(v, "seat:CHILD"))], [3_000_000, 2_000_000, "c_child"], "ลำดับ");
    const v2 = P(CAB({ adults: 1, children: 1, prices: [rows[0] as Rec] })); eq(item(v2, "seat:CHILD").unitMinor, 3_000_000, "ไม่มี ADULT ของเคบิน ⇒ เด็กใช้แถวไม่ระบุคน");
  });
  await st2("Q-8", "แถวของเคบินอื่นไม่ใช้ข้ามกัน: ขอ ct_M ⇒ 38,900 (c_baseM) · ขอ ct_D ⇒ 32,900", () => {
    needCabin(); const rows = [cabRows.base, cabRows.baseM];
    eq([item(P(CAB({ cabin: "ct_M", prices: rows })), "seat:ADULT").unitMinor, item(P(CAB({ prices: rows })), "seat:ADULT").unitMinor], [3_890_000, 3_290_000], "ผล");
  });
  await st2("Q-9", "แถวเคบินสกุลอื่น (USD) บนใบ THB ไม่ถูกใช้ ⇒ PRICE_MISSING · ใบ USD ใช้แถวเคบิน USD", () => {
    needCabin(); const usd = price({ id: "c_usd", cabinTypeId: "ct_D", amount: 95_000, currency: "USD" });
    eq(failReason(resolveRaw(mk(CAB({ prices: [usd] })))), "PRICE_MISSING", "ใบ THB");
    eq(item(P(CAB({ currency: "USD", prices: [usd] })), "seat:ADULT").unitMinor, 95_000, "ใบ USD");
  });
  await st2("Q-10", "ลายนิ้วมือ: เคบินต่าง (ct_D vs ct_S ราคาเท่ากัน) ⇒ ข้อความต่าง · เคบินเดียวกันสองครั้ง ⇒ ข้อความเดิม · ข้อความมีรหัสเคบิน · ไม่มีเคบิน ⇒ เท่าค่าก่อนใบ (PC-2)", () => {
    needCabin(); const rows = [price({ id: "c1", cabinTypeId: "ct_D", amount: 3_000_000 }), price({ id: "c2", cabinTypeId: "ct_S", amount: 3_000_000 })];
    const a = fpOf(CAB({ prices: rows })), a2 = fpOf(CAB({ prices: rows })), b = fpOf(CAB({ cabin: "ct_S", prices: rows }));
    eq([a === a2, a !== b, a.includes("ct_D") && b.includes("ct_S")], [true, true, true], "ลายนิ้วมือ");
  });
  await st2("Q-11", "P3 (MP §5 ข ระดับตัวเลือกราคา): แก้ราคาเคบิน 32,900 → 33,900 ⇒ ลายนิ้วมือเปลี่ยน · แก้ราคาเคบินอื่น (ct_M) ⇒ ลายนิ้วมือของ ct_D ไม่เปลี่ยน", () => {
    needCabin(); const f0 = fpOf(CAB({ prices: [cabRows.base, cabRows.baseM] }));
    const f1 = fpOf(CAB({ prices: [{ ...cabRows.base, amountMinor: 3_390_000 }, cabRows.baseM] })), f2 = fpOf(CAB({ prices: [cabRows.base, { ...cabRows.baseM, amountMinor: 1 }] }));
    eq([f0 !== f1, f0 === f2], [true, true], "ลายนิ้วมือ");
  });
  await st2("Q-12", "ตัวเลือก/วันในสัปดาห์/ช่วงเดินทางของแถวเคบินยังมีผลเหมือนแถวเดิม: แถวเคบินของตัวเลือกอื่น ⇒ ไม่ใช้ · weekdayMask ไม่ตรงวัน ⇒ ไม่ใช้ · travelTo ก่อนวันเดินทาง ⇒ ไม่ใช้ (ใช้ฐานของเคบิน)", () => {
    needCabin(); const rows = [cabRows.base, price({ id: "c_opt", cabinTypeId: "ct_D", optionId: "o_other", departureId: "d_x", amount: 9 }), price({ id: "c_wd", cabinTypeId: "ct_D", departureId: "d_x", weekdayMask: 0, amount: 8 }), price({ id: "c_tr", cabinTypeId: "ct_D", departureId: "d_x", travelTo: "2027-01-01", amount: 7 })];
    eq(item(P(CAB({ depId: "d_x", prices: rows })), "seat:ADULT").unitMinor, 3_290_000, "ผล");
  });
  await st2("Q-13", "หลายฤดูทับ (ลำดับความสำคัญ): ฤดูบนสุดที่มีราคาของเคบินนี้ชนะ · ฤดูบนสุดที่ไม่มีแถวเคบิน ⇒ ข้ามไปฤดูถัดไปของเคบิน", () => {
    needCabin(); const seas = [season("s_lo", "2027-05-01", "2027-06-30", 0), season("s_hi", "2027-05-05", "2027-05-20", 10)];
    const rows = [cabRows.base, price({ id: "c_lo", cabinTypeId: "ct_D", seasonId: "s_lo", amount: 3_400_000 }), price({ id: "x_hi", seasonId: "s_hi", amount: 9_000_000 })];
    eq(item(P(CAB({ prices: rows, seasons: seas })), "seat:ADULT").unitMinor, 3_400_000, "ข้ามฤดูบนสุดที่ไม่มีแถวเคบิน");
    eq(item(P(CAB({ prices: [...rows, price({ id: "c_hi", cabinTypeId: "ct_D", seasonId: "s_hi", amount: 3_700_000 })], seasons: seas })), "seat:ADULT").unitMinor, 3_700_000, "ฤดูบนสุดของเคบิน");
  });
  await st2("Q-14", "ใบเสนอเคบินบนสินค้า USD + ค่าอุทยาน THB เก็บแทน (ภาพ 03: 2 × ฿1,800) ⇒ ยอดคนละ 95.00 USD (แถวเคบิน) + บรรทัดบาท 360,000 สตางค์ ตรงตัว · ยอดรวมแปลงด้วยอัตราล็อก", () => {
    needCabin(); const park = { ...X_PARK, id: "x_pk", paxPrices: { ADULT: 180_000 } };
    const v = P(CAB({ currency: "USD", adults: 2, prices: [price({ id: "c_usd", cabinTypeId: "ct_D", amount: 95_000, currency: "USD" })], extras: [park] }));
    const pk = item(v, "extra:x_pk:ADULT");
    eq([item(v, "seat:ADULT").unitMinor, Number(pk.amountSatang) / Number(pk.qty), pk.amountSatang, asArr(pk.priceTrace)[0]?.note], [95_000, 180_000, 360_000, "FX_FROM_THB"], "บรรทัด");
  });
  const same = (o: MkO) => { const a = P(CAB(o)), b = P({ ...CAB(o), cabin: null, prices: asArr(o.prices).map((r) => ({ ...r, cabinTypeId: null })) }); return [a, b] as const; };
  await st2("Q-15", "ส่วนลดโค้ด (THB) บนใบเสนอเคบิน คิดสูตรเดิม: ส่วนลด/ยอดของบรรทัดเท่าใบไม่ระบุเคบินที่ราคาเท่ากัน", () => {
    needCabin(); const o: MkO = { prices: [price({ id: "c_b", cabinTypeId: "ct_D", amount: 3_290_000 })], promoCode: "SEA10", rules: [rule("ru_promo", { kind: "PROMO_CODE", code: "SEA10", mode: "PCT", pct: 10 })] };
    const [a, b] = same(o); eq([item(a, "seat:ADULT").discountSatang, item(a, "seat:ADULT").amountSatang, R(a.totals).payableSatang], [item(b, "seat:ADULT").discountSatang, item(b, "seat:ADULT").amountSatang, R(b.totals).payableSatang], "ส่วนลด");
  });
  await st2("Q-16", "เอเจนซี่บนใบเสนอเคบิน: คอมมิชชัน/ส่งร้าน เท่าใบไม่ระบุเคบินที่ราคาเท่ากัน (สูตรเดิม)", () => {
    needCabin(); const o: MkO = { channel: "AGENT_PORTAL", actor: "AGENT", agency: agencyIn(), prices: [price({ id: "c_b", cabinTypeId: "ct_D", amount: 3_290_000 })] };
    const [a, b] = same(o); const c = (v: Rec) => { const x = R(v.commission); return [x.commissionSatang, x.remitToShopSatang, x.baseSatang]; }; eq(c(a), c(b), "คอมฯ");
  });
  await st2("Q-17", "งวดชำระ (มัดจำ 30%) และตารางยกเลิกบนใบเสนอเคบิน เท่าใบไม่ระบุเคบินที่ราคาเท่ากัน", () => {
    needCabin(); const o: MkO = { prices: [price({ id: "c_b", cabinTypeId: "ct_D", amount: 3_290_000 })], policy: { "trips.pay.depositPct": 30, "trips.pay.balanceDueDaysBefore": 30 } };
    const [a, b] = same(o); const s2 = (v: Rec) => asArr(v.paymentSchedule).map((x) => [x.kind, x.amountSatang]); eq([s2(a), a.cancelLadder], [s2(b), b.cancelLadder], "งวด/ยกเลิก");
  });
  await st2("Q-18", "แถวเคบินของตัวเลือกที่ตรงรอบ (optionId = o_join) ชนะแถวเคบินไม่ระบุตัวเลือก (bestRow เดิม) · แถวเคบิน weekdayMask ตรงวันใช้ได้", () => {
    needCabin(); const wd = new Date("2027-05-10T00:00:00Z").getUTCDay();
    const rows = [cabRows.base, price({ id: "c_opt", cabinTypeId: "ct_D", optionId: "o_join", amount: 3_390_000 })];
    eq(item(P(CAB({ prices: rows })), "seat:ADULT").unitMinor, 3_390_000, "ตัวเลือกตรง");
    eq(item(P(CAB({ prices: [price({ id: "c_wd", cabinTypeId: "ct_D", weekdayMask: 1 << wd, amount: 3_100_000 })] })), "seat:ADULT").unitMinor, 3_100_000, "วันตรง");
  });
  await st2("Q-19", "แถวรายรอบของเคบินของรอบอื่น (departureId อื่น) ไม่ถูกใช้ ⇒ ฐานของเคบิน", () => {
    needCabin(); eq(item(P(CAB({ depId: "d_y", prices: [cabRows.base, cabRows.depCab] })), "seat:ADULT").unitMinor, 3_290_000, "ผล");
  });
  await st2("Q-21", "r1 OC-1: อินพุต cabinTypeId: null ⇒ ล้ม INVALID_INPUT/VALIDATION (ไม่ใช่ราคา) · คำขอปกติหลังจากนั้นยังได้ค่าก่อนใบเดิม (PC-2) — ไม่มีสถานะค้าง", () => {
    needCabin(); const r = resolveRaw({ ...mk({}), cabinTypeId: null }); ok(r.ok === false && ["INVALID_INPUT", "VALIDATION"].includes(String(r.code)), `null: ${fmt(r)}`);
    eq(sha(fpOf({})), PIN_FP["ฐาน 2 ผู้ใหญ่"], "คำขอถัดไป"); INFO.push(`Q-21: cabinTypeId null ⇒ ${String(r.code)}`);
  });
  await st2("Q-20", "ผลใบเสนอเคบินไม่ขึ้นกับลำดับแถวราคาในอินพุต (กลับลำดับ ⇒ ผลคิดราคา/ลายนิ้วมือเดิม)", () => {
    needCabin(); const rows = [cabRows.base, cabRows.seasonCab, cabRows.depCab, cabRows.baseM, cabRows.seasonAll];
    const a = CAB({ depId: "d_x", prices: rows, seasons: SEAS }), b = CAB({ depId: "d_x", prices: [...rows].reverse(), seasons: SEAS });
    eq([canon(P(a)), fpOf(a)], [canon(P(b)), fpOf(b)], "ลำดับ");
  });
  groupLine("Q");

  // ═══════════════ S setPrice เคบิน (ฐานจริง) ═══════════════
  section("S", "setPrice ราคาเคบินบนสินค้าที่ผูกเรือ (SN-2)");
  const need = () => { needSetup(); if (!BP || !BV) throw new AssertFail("ฟิกซ์เจอร์ PC-5 ไม่สำเร็จ"); return { p: BP, v: BV }; };
  await st2("S-1", "ประเภทเฉพาะเรือของสินค้า (D) ⇒ ok · แถว cabinTypeId = D · ฤดู/รายรอบของเคบินตั้งได้ · ตั้งซ้ำคีย์เดิม ⇒ แก้ยอด (แถวเดียว)", async () => {
    const { p, v } = need(); const sid = rid("sea"); await insertRow(pool, "TripSeason", { id: sid, tenantId: tA, unitId: uA, name: "ฤดูหลัก", dateStart: "2027-05-01", dateEnd: "2027-10-31", priority: 0, status: "ACTIVE", updatedAt: nowD() });
    okR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: v.types.D, currency: "THB", amountMinor: 3_290_000 }), "ฐาน");
    okR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: v.types.D, seasonId: sid, currency: "THB", amountMinor: 3_590_000 }), "ฤดู");
    okR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: v.types.D, currency: "THB", amountMinor: 3_300_000 }), "ตั้งซ้ำ");
    const rows = (await pricesOf(p.id)).filter((r) => r.c === v.types.D);
    eq(sorted(rows.map((r) => `${r.s ?? "-"}:${String(r.a)}`)), sorted([`-:3300000`, `${sid}:3590000`]), "แถว");
  });
  await st2("S-2", "ประเภทใช้ร่วมของหน่วย (vesselId null) ⇒ ok", async () => {
    const { p } = need(); const sh = await mkType({ vesselId: null });
    okR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: sh, currency: "THB", amountMinor: 2_000_000 }), "ใช้ร่วม");
    ok((await pricesOf(p.id)).some((r) => r.c === sh), "ไม่มีแถว");
  });
  await st2("S-3", "ประเภทเฉพาะเรือลำอื่น ⇒ VALIDATION CABIN_TYPE_OTHER_VESSEL · ARCHIVED ⇒ VALIDATION CABIN_TYPE_ARCHIVED · ไม่มีแถว", async () => {
    const { p } = need(); const other = await mkVes(); const arch = await mkType({ vesselId: null, status: "ARCHIVED" }); const n0 = (await pricesOf(p.id)).length;
    failR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: other.types.D, currency: "THB", amountMinor: 1 }), "VALIDATION", "เรือลำอื่น", "CABIN_TYPE_OTHER_VESSEL");
    failR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: arch, currency: "THB", amountMinor: 1 }), "VALIDATION", "ARCHIVED", "CABIN_TYPE_ARCHIVED");
    eq((await pricesOf(p.id)).length, n0, "ไม่มีแถวใหม่");
  });
  await st2("S-4", "ประเภทของร้าน B / ไม่มีจริง ⇒ NOT_FOUND · ไม่มีแถว", async () => {
    const { p } = need(); const tb = await mkType({ t: tB, u: uB }); const n0 = (await pricesOf(p.id)).length;
    failR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: tb, currency: "THB", amountMinor: 1 }), "NOT_FOUND", "ร้าน B");
    failR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: rid("noty"), currency: "THB", amountMinor: 1 }), "NOT_FOUND", "ไม่มีจริง");
    eq((await pricesOf(p.id)).length, n0, "ไม่มีแถวใหม่");
  });
  await st2("S-5", "สกุลของแถวราคาเคบินต้องตรงสินค้า: สินค้า THB ส่ง USD ⇒ CURRENCY_NOT_ALLOWED · สินค้า USD (ผูกเรือ) ส่ง USD ⇒ ok", async () => {
    const { p, v } = need(); const pu = await mkProd({ vesselId: v.vessel, currency: "USD" });
    failR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: v.types.S, currency: "USD", amountMinor: 80_000 }), "CURRENCY_NOT_ALLOWED", "THB ส่ง USD");
    okR(await setPrice({ productId: pu.id, paxTypeId: pu.pt.ADULT, cabinTypeId: v.types.S, currency: "USD", amountMinor: 80_000 }), "USD");
  });
  await st2("S-6", "removePrice แถวเคบิน (เหตุผล ≥ 10) ⇒ ok · แถวหาย · ตั้งใหม่คีย์เดิมได้", async () => {
    const { p, v } = need(); const r = okR(await setPrice({ productId: p.id, paxTypeId: p.pt.CHILD, cabinTypeId: v.types.M, currency: "THB", amountMinor: 2_500_000 }), "ตั้ง");
    const id = String(R(r.value).id); const f = PRS?.removePrice as AnyFn;
    okR(R(await f(SC(), { id, reason: "ทดสอบลบราคาเคบินรอบ a2" })), "ลบ"); ok(!(await pricesOf(p.id)).some((x) => x.id === id), "แถวยังอยู่");
    okR(await setPrice({ productId: p.id, paxTypeId: p.pt.CHILD, cabinTypeId: v.types.M, currency: "THB", amountMinor: 2_600_000 }), "ตั้งใหม่");
  });
  await st2("S-8", "r1 setPrice เคบินบนสินค้าที่ไม่มีจริง ⇒ NOT_FOUND (เปลี่ยนจากเดิม CABIN_NOT_AVAILABLE — ตรวจสินค้าก่อน · ตรึงค่าใหม่)", async () => {
    const { v } = need(); failR(await setPrice({ productId: rid("nop"), paxTypeId: null, cabinTypeId: v.types.D, currency: "THB", amountMinor: 1 }), "NOT_FOUND", "สินค้าไม่มีจริง");
  });
  await st2("S-7", "แถวเคบินไม่ระบุประเภทคน (paxTypeId null) ตั้งได้ · listPrices คืน cabinTypeId ของแถว · ฤดูของร้าน B ⇒ NOT_FOUND", async () => {
    const { p, v } = need(); const r = okR(await setPrice({ productId: p.id, paxTypeId: null, cabinTypeId: v.types.S, currency: "THB", amountMinor: 2_790_000 }), "ไม่ระบุคน");
    const lp = PRS?.listPrices as AnyFn; const ls = asArr(R(await lp(SC(), { productId: p.id })).value);
    eq(ls.find((x) => x.id === R(r.value).id)?.cabinTypeId, v.types.S, "listPrices");
    const sb = rid("sea"); await insertRow(pool, "TripSeason", { id: sb, tenantId: tB, unitId: uB, name: "ฤดู B", dateStart: "2027-05-01", dateEnd: "2027-10-31", priority: 0, status: "ACTIVE", updatedAt: nowD() });
    failR(await setPrice({ productId: p.id, paxTypeId: null, cabinTypeId: v.types.S, seasonId: sb, currency: "THB", amountMinor: 1 }), "NOT_FOUND", "ฤดูร้าน B");
  });
  groupLine("S");

  // ═══════════════ B applyCabinBasePrices ═══════════════
  section("B", "applyCabinBasePrices (SN-3 · m7)");
  /** r1: ประเภทใช้ร่วม ACTIVE ที่มีราคาฐาน THB ของหน่วย uA (ใช้กับเรือทุกลำได้ตาม SN-3) */
  const sharedOk = async () => (await q<{ id: string }>(`SELECT id FROM "VesselCabinType" WHERE "unitId" = $1 AND "vesselId" IS NULL AND status = 'ACTIVE' AND "basePriceMinor" IS NOT NULL AND currency = 'THB'`, [uA])).map((r) => r.id);
  await st2("B-1", "r2 (มติ): สินค้าผูกเรือ THB ไม่มีราคา ⇒ created = ประเภทเฉพาะเรือ M D S (38,900 · 32,900 · 27,900) + ประเภทใช้ร่วมที่เคบินในผัง PUBLISHED ของเรือใช้อยู่ · ประเภทใช้ร่วมที่เรือไม่ได้ใช้ ⇒ skipped NOT_ON_VESSEL ไม่มีแถว · แถว {paxTypeId null · season null · departure null}", async () => {
    needSetup(); const v = await mkVes(); const p = await mkProd({ vesselId: v.vessel }); const shU = await mkType({ vesselId: null, base: 1_500_000 }), shN = await mkType({ vesselId: null, base: 1_600_000 });
    await mkPlanWith(v.vessel, [shU], "PUBLISHED");
    const r = okR(await apply(OA(), { unitId: uA, productId: p.id }), "apply");
    eq(sorted(createdIds(r)), sorted([v.types.M, v.types.D, v.types.S, shU].map(String)), `created ${fmt(r.created)}`);
    ok(skippedOf(r).includes(`${shN}:NOT_ON_VESSEL`), `skipped ${fmt(r.skipped)}`);
    const rows = await pricesOf(p.id); const amt = (c: string | undefined) => rows.find((x) => x.c === c)?.a;
    eq([amt(v.types.M), amt(v.types.D), amt(v.types.S), amt(shU), amt(shN)], [3_890_000, 3_290_000, 2_790_000, 1_500_000, undefined], "ราคา");
    eq(rows.every((x) => x.p === null && x.s === null && x.d === null), true, "มิติ");
  });
  await st2("B-2", "รันซ้ำ ⇒ created [] · skipped ทุกประเภท EXISTS · ไม่มีแถวเพิ่ม · m7: เคบินที่มีแถว ADULT อยู่แล้ว (ราคาที่ร้านแก้) ⇒ EXISTS ไม่ทับ", async () => {
    needSetup(); const v = await mkVes(); const p = await mkProd({ vesselId: v.vessel });
    okR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: v.types.D, currency: "THB", amountMinor: 3_000_000 }), "ร้านตั้ง D");
    const r1 = okR(await apply(OA(), { unitId: uA, productId: p.id }), "ครั้งแรก");
    ok(skippedOf(r1).includes(`${v.types.D}:EXISTS`) && !createdIds(r1).includes(v.types.D ?? ""), `m7 ${fmt(r1)}`);
    const n = (await pricesOf(p.id)).length; const r2 = okR(await apply(OA(), { unitId: uA, productId: p.id }), "ซ้ำ");
    eq([createdIds(r2), (await pricesOf(p.id)).length, (await pricesOf(p.id)).find((x) => x.c === v.types.D && x.p === p.pt.ADULT)?.a], [[], n, 3_000_000], "ซ้ำ/ไม่ทับ");
  });
  await st2("B-3", "ข้าม + เหตุ: ประเภทไม่มีราคาฐาน ⇒ NO_BASE_PRICE · สกุลประเภท USD บนสินค้า THB ⇒ CURRENCY_MISMATCH · ประเภท ARCHIVED / ของเรือลำอื่น ⇒ ไม่ถูกใช้", async () => {
    needSetup(); const v = await mkVes(tA, uA, { noBase: ["M"] }); const p = await mkProd({ vesselId: v.vessel });
    await pool.query(`UPDATE "VesselCabinType" SET currency = 'USD' WHERE id = $1`, [v.types.S]); await pool.query(`UPDATE "VesselCabinType" SET status = 'ARCHIVED' WHERE id = $1`, [v.types.D]);
    const other = await mkVes();
    const r = okR(await apply(OA(), { unitId: uA, productId: p.id }), "apply");
    ok(skippedOf(r).includes(`${v.types.M}:NO_BASE_PRICE`) && skippedOf(r).includes(`${v.types.S}:CURRENCY_MISMATCH`), `skipped ${fmt(r.skipped)}`);
    const rows = await pricesOf(p.id); eq([v.types.M, v.types.D, v.types.S, other.types.D].filter((x) => rows.some((r2) => r2.c === x)), [], "ไม่มีแถวของประเภทที่ข้าม");
  });
  await st2("B-4", "seasonId ⇒ แถวระดับฤดู · m7 ต่อระดับ: ฐานมีแถวแล้วไม่กันฤดู · ฤดูของร้าน B ⇒ NOT_FOUND", async () => {
    needSetup(); const v = await mkVes(); const p = await mkProd({ vesselId: v.vessel }); const sid = rid("sea"), sb = rid("sea");
    await insertRow(pool, "TripSeason", { id: sid, tenantId: tA, unitId: uA, name: "ฤดู", dateStart: "2027-05-01", dateEnd: "2027-10-31", priority: 0, status: "ACTIVE", updatedAt: nowD() });
    await insertRow(pool, "TripSeason", { id: sb, tenantId: tB, unitId: uB, name: "ฤดู B", dateStart: "2027-05-01", dateEnd: "2027-10-31", priority: 0, status: "ACTIVE", updatedAt: nowD() });
    okR(await apply(OA(), { unitId: uA, productId: p.id }), "ฐาน");
    const r = okR(await apply(OA(), { unitId: uA, productId: p.id, seasonId: sid }), "ฤดู"); ok(createdIds(r).includes(v.types.D ?? ""), `ฤดู ${fmt(r)}`);
    eq((await pricesOf(p.id)).filter((x) => x.s === sid).length >= 3, true, "แถวฤดู");
    const rb = await apply(OA(), { unitId: uA, productId: p.id, seasonId: sb }); ok(rb.ok === false && rb.code === "NOT_FOUND", `ฤดูร้าน B: ${fmt(rb)}`);
  });
  await st2("B-5", "ด่าน: สินค้าไม่ผูกเรือ ⇒ BAD_STATE (OC-3) · STAFF ไม่มีสิทธิ์ / มีแค่ product.edit ⇒ FORBIDDEN · trips.price.edit ⇒ ok · ร้าน B ใช้สินค้า A ⇒ NOT_FOUND · คีย์เกิน ⇒ INVALID_INPUT · ไม่มีแถว", async () => {
    needSetup(); const v = await mkVes(); const p = await mkProd({ vesselId: v.vessel }); const np = await mkProd();
    const c = (r: Rec) => String(r.code);
    eq([c(await apply(OA(), { unitId: uA, productId: np.id })), c(await apply(cx("none"), { unitId: uA, productId: p.id })), c(await apply(cx("pedit"), { unitId: uA, productId: p.id })), c(await apply(cx("ob"), { unitId: uB, productId: p.id })), c(await apply(OA(), { unitId: uA, productId: p.id, x: 1 }))],
      ["BAD_STATE", "FORBIDDEN", "FORBIDDEN", "NOT_FOUND", "INVALID_INPUT"], "ด่าน");
    eq([(await pricesOf(p.id)).length, (await pricesOf(np.id)).length], [0, 0], "ไม่มีแถว");
    okR(await apply(cx("price"), { unitId: uA, productId: p.id }), "price.edit");
  });
  await st2("B-6", "P5 สองคนพร้อมกัน (สองการเชื่อมต่อ · ตัวขวางถือ advisory/แถวสินค้า) ⇒ แต่ละเคบินมีแถวเดียว · created รวมกันไม่ซ้ำ · ไม่มี 40P01", async () => {
    needSetup(); const v = await mkVes(); const p = await mkProd({ vesselId: v.vessel });
    const b = await blocker(`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]); let rs: Rec[] = [];
    try { const pa = apply(OA(), { unitId: uA, productId: p.id }), pb = apply(cx("price"), { unitId: uA, productId: p.id }); await mustWait(b, 1); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 30_000, "แข่ง"); } finally { await release(b); }
    ok(!/40P01|deadlock/i.test(JSON.stringify(rs)), `40P01 ${fmt(rs)}`);
    const all = rs.flatMap(createdIds); // r2 (มติ): ประเภทใช้ร่วมที่เรือไม่ได้ใช้ไม่ถูกสร้าง ⇒ M D S เท่านั้น
    eq(sorted(all), sorted([v.types.M, v.types.D, v.types.S].map(String)), `created ${fmt(rs)}`);
    eq((await q(`SELECT "cabinTypeId" FROM "TripPrice" WHERE "productId" = $1 GROUP BY "cabinTypeId", "seasonId" HAVING count(*) > 1`, [p.id])).length, 0, "แถวซ้ำ");
  });
  await st2("B-7", "audit trips.price.set ต่อแถวที่สร้าง (after มี cabinTypeId) · ไม่มี audit ของแถวที่ข้าม", async () => {
    needSetup(); const v = await mkVes(tA, uA, { noBase: ["M"] }); const p = await mkProd({ vesselId: v.vessel });
    const r = okR(await apply(OA(), { unitId: uA, productId: p.id }), "apply"); const rows = await pricesOf(p.id);
    const au = await q<Rec>(`SELECT "targetId" FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.price.set' AND "targetId" = ANY($2::text[])`, [tA, rows.map((x) => String(x.id))]);
    eq([au.length, rows.length, sorted(createdIds(r))], [2, 2, sorted([v.types.D, v.types.S].map(String))], "audit ต่อแถว (r2: D S เท่านั้น)");
  });
  await st2("B-8", "r2 ประเภทใช้ร่วมที่อยู่เฉพาะในเวอร์ชัน RETIRED ⇒ skipped NOT_ON_VESSEL · ใช้ในร่าง (DRAFT) ⇒ created", async () => {
    needSetup(); const v = await mkVes(); const p = await mkProd({ vesselId: v.vessel }); const shR = await mkType({ vesselId: null }), shD = await mkType({ vesselId: null });
    await mkPlanWith(v.vessel, [shR], "RETIRED"); await mkPlanWith(v.vessel, [shD], "DRAFT");
    const r = okR(await apply(OA(), { unitId: uA, productId: p.id }), "apply");
    eq([skippedOf(r).includes(`${shR}:NOT_ON_VESSEL`), createdIds(r).includes(shD), (await pricesOf(p.id)).some((x) => x.c === shR)], [true, true, false], `ผล ${fmt(r)}`);
  });
  await st2("B-9", "r2 เพิ่มเคบินประเภทใช้ร่วมใหม่ในผังร่างแล้วกดซ้ำ ⇒ created เฉพาะประเภทใหม่ · ของเดิม EXISTS", async () => {
    needSetup(); const v = await mkVes(); const p = await mkProd({ vesselId: v.vessel }); const sh1 = await mkType({ vesselId: null }), sh2 = await mkType({ vesselId: null });
    const d = await mkPlanWith(v.vessel, [sh1], "DRAFT");
    okR(await apply(OA(), { unitId: uA, productId: p.id }), "ครั้งแรก");
    await addCabin(d.versionId, d.deckId, v.vessel, sh2);
    const r = okR(await apply(OA(), { unitId: uA, productId: p.id }), "ครั้งที่สอง");
    eq([createdIds(r), skippedOf(r).includes(`${sh1}:EXISTS`)], [[sh2], true], `ผล ${fmt(r)}`);
  });
  await st2("B-10", "r2 หลังประเภทใช้ร่วมถูกข้าม (NOT_ON_VESSEL) ⇒ updateCabinType ย้ายประเภทนั้นไปเป็นเฉพาะเรือลำอื่นได้ (ไม่ติด CABIN_TYPE_IN_USE)", async () => {
    needSetup(); const v = await mkVes(), w = await mkBareVes(); const p = await mkProd({ vesselId: v.vessel }); const sh = await mkType({ vesselId: null });
    ok(skippedOf(okR(await apply(OA(), { unitId: uA, productId: p.id }), "apply")).includes(`${sh}:NOT_ON_VESSEL`), "ไม่ถูกข้าม");
    okR(R(await (VES?.updateCabinType as AnyFn)(OA(), { unitId: uA, cabinTypeId: sh, expectedUpdatedAt: await typeUa(sh), vesselId: w.vessel })), "ย้าย");
  });
  groupLine("B");

  // ═══════════════ F ค่าบังคับ + สกุล ═══════════════
  section("F", "ค่าบังคับ M4 · เงินเก็บแทน THB บนสินค้าสกุลอื่น (OQ10 · m3) · เปลี่ยนสกุลสินค้า");
  await st2("F-1", "M4 createExtra: LIVEABOARD + mandatory + PER_BOAT_NIGHT ⇒ ล้ม (BOAT_NIGHT_PER_BOOKING · OC-4) ไม่มีแถว · ไม่ mandatory ⇒ ok · TOUR mandatory PER_BOAT_NIGHT ⇒ ทางเดิม (ok)", async () => {
    needSetup(); const p = await mkProd(), tp = await mkProd({ type: "TOUR" });
    const r = await prodCall("createExtra", OA(), extraIn(p, { kind: "OTHER", basis: "PER_BOAT_NIGHT", mandatory: true }));
    ok(r.ok === false, `สร้างได้: ${fmt(r)}`); eq(await extrasOf(p.id), 0, "ไม่มีแถว"); INFO.push(`F-1: ${fmt(r).slice(0, 160)}`);
    okR(await prodCall("createExtra", OA(), extraIn(p, { kind: "OTHER", basis: "PER_BOAT_NIGHT", mandatory: false })), "ไม่ mandatory");
    okR(await prodCall("createExtra", OA(), extraIn(tp, { kind: "OTHER", basis: "PER_BOAT_NIGHT", mandatory: true })), "TOUR");
  });
  await st2("F-2", "M4 updateExtra: เปลี่ยนรายการเป็น mandatory + PER_BOAT_NIGHT บน LIVEABOARD ⇒ ล้ม · แถวเดิมไม่เปลี่ยน", async () => {
    needSetup(); const p = await mkProd(); const id = String(okR(await prodCall("createExtra", OA(), extraIn(p, { kind: "OTHER", basis: "PER_BOOKING", mandatory: true })), "สร้าง").id);
    const r = await prodCall("updateExtra", OA(), { unitId: uA, extraId: id, basis: "PER_BOAT_NIGHT" });
    ok(r.ok === false, `แก้ได้: ${fmt(r)}`); eq([(await extraRow(id)).basis, (await extraRow(id)).mandatory], ["PER_BOOKING", true], "ไม่เปลี่ยน");
  });
  await st2("F-3", "สินค้า LIVEABOARD USD: createExtra ค่าอุทยาน THB passThrough true ⇒ ok สกุล THB (OQ10) · ไม่ส่ง currency ⇒ สกุลสินค้า (USD) เดิม", async () => {
    needSetup(); const p = await mkProd({ currency: "USD" });
    const id = String(okR(await prodCall("createExtra", OA(), extraIn(p, { currency: "THB", passThrough: true })), "THB เก็บแทน").id);
    eq([(await extraRow(id)).currency, (await extraRow(id)).pt], ["THB", true], "แถว");
    const id2 = String(okR(await prodCall("createExtra", OA(), extraIn(p, { kind: "PORT_FEE", basis: "PER_BOOKING" })), "ไม่ระบุสกุล").id); eq((await extraRow(id2)).currency, "USD", "สกุลสินค้า");
  });
  await st2("F-4", "m3: updateExtra ปิด passThrough บนรายการ THB ของสินค้า USD ⇒ CURRENCY_MISMATCH · แถวไม่เปลี่ยน", async () => {
    needSetup(); const p = await mkProd({ currency: "USD" }); const id = String(okR(await prodCall("createExtra", OA(), extraIn(p, { currency: "THB", passThrough: true })), "สร้าง").id);
    failR(await prodCall("updateExtra", OA(), { unitId: uA, extraId: id, passThrough: false }), "CURRENCY_MISMATCH", "ปิดเก็บแทน");
    eq([(await extraRow(id)).currency, (await extraRow(id)).pt], ["THB", true], "ไม่เปลี่ยน");
  });
  await st2("F-5", "updateProduct เปลี่ยนสกุล LIVEABOARD THB → USD (ยังไม่มีราคา): รายการเก็บแทน THB คงสกุล THB · รายการไม่เก็บแทนตามสกุลใหม่ (USD)", async () => {
    needSetup(); const p = await mkProd();
    const a = String(okR(await prodCall("createExtra", OA(), extraIn(p, { passThrough: true })), "เก็บแทน").id), b = String(okR(await prodCall("createExtra", OA(), extraIn(p, { kind: "EQUIPMENT", basis: "PER_BOOKING", mandatory: false, passThrough: false })), "อุปกรณ์").id);
    const ua = (await q<{ u: string }>(`SELECT "updatedAt"::text AS u FROM "TripProduct" WHERE id = $1`, [p.id]))[0]?.u;
    const r = await prodCall("updateProduct", OA(), { unitId: uA, productId: p.id, currency: "USD" }); INFO.push(`F-5 updateProduct: ${fmt(r).slice(0, 120)} (updatedAt ${ua})`);
    okR(r, "เปลี่ยนสกุล"); eq([(await extraRow(a)).currency, (await extraRow(b)).currency], ["THB", "USD"], "สกุลรายการเสริม");
  });
  await st2("F-6", "ตัวเลือกราคา (บริสุทธิ์): รายการเสริมของสินค้า THB เก็บแทนบนใบ USD (ไม่ใช่ระดับหน่วย) ⇒ บรรทัดเท่ารายการระดับหน่วยแบบเดียวกันทุกช่องเงิน (unitMinor thbUnitSatang amountSatang discountSatang commissionBp vatSatang taxKind note) — สูตรเดิม ไม่มีสูตรใหม่", () => {
    const prodX = { ...X_PARK, id: "x_pk", paxPrices: { ADULT: 180_000, CHILD: 90_000 } }, unitX = { ...prodX, unitLevel: true };
    const base = { productType: "LIVEABOARD", currency: "USD", adults: 2, children: 1, prices: [price({ id: "b_usd", amount: 90_000, currency: "USD" }), price({ id: "b_usdc", paxTypeId: "pt_C", amount: 60_000, currency: "USD" })], days: 4, nights: 3 } as MkO;
    const r = resolveRaw(mk({ ...base, extras: [prodX] })); if (r.ok !== true) throw new AssertFail(`สินค้า THB บนใบ USD: ${fmt(r)}`);
    const u = P({ ...base, extras: [unitX] }); const pick = (v: Rec) => items(v).filter((i) => String(i.itemRef).startsWith("extra:x_pk")).map((i) => [i.itemRef, i.unitMinor, i.amountSatang, i.discountSatang, i.commissionBp, i.vatSatang, i.taxKind, asArr(i.priceTrace)[0]?.note]);
    eq(pick(R(r.value)), pick(u), "บรรทัดเงินเก็บแทน"); eq(R(R(r.value).totals), R(u.totals), "ยอดรวม");
  });
  await st("F-7", "ตัวควบคุมตัวเลือกราคา: รายการเสริมของสินค้า THB ไม่เก็บแทนบนใบ USD ⇒ CURRENCY_NOT_ALLOWED (เดิม · ต้องคง)", () => {
    const r = resolveRaw(mk({ productType: "LIVEABOARD", currency: "USD", prices: [price({ id: "b_usd", amount: 90_000, currency: "USD" })], extras: [{ ...X_CAM, id: "x_eq", mandatory: true }], days: 4, nights: 3 }));
    eq([r.ok, r.code], [false, "CURRENCY_NOT_ALLOWED"], "ผล");
  });
  await st2("F-8", "ดำน้ำลึกรายวัน THB เก็บแทน PER_PAX_DAY บนใบ USD (3 คืน ⇒ 4 วัน): qty = คน × 4 · thbUnitSatang ต่อหน่วยคงที่ · amountSatang = บาท × qty ตรงตัว", () => {
    const dive = { id: "x_dive", kind: "PARK_FEE", basis: "PER_PAX_DAY", mandatory: true, priceMinor: 20_000, paxPrices: null, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", label: "ดำน้ำลึก" };
    const r = resolveRaw(mk({ productType: "LIVEABOARD", currency: "USD", adults: 2, prices: [price({ id: "b_usd", amount: 90_000, currency: "USD" })], extras: [dive], days: 4, nights: 3 }));
    if (r.ok !== true) throw new AssertFail(`ผล: ${fmt(r)}`); const i = item(R(r.value), "extra:x_dive");
    eq([i.qty, Number(i.amountSatang) / Number(i.qty), i.amountSatang], [8, 20_000, 160_000], "บรรทัด");
  });
  await st2("F-9", "ฐานจริง (OQ10 ปลายทาง): สินค้า LIVEABOARD USD ไม่ผูกเรือ + รอบนับที่นั่ง + ราคา USD 950.00 + ค่าอุทยาน THB ฿1,800 เก็บแทน (createExtra) ⇒ quoteTrips ok · บรรทัดอุทยาน thbUnitSatang 180,000 · amountSatang 360,000 (2 คน) · buildTripBookingSnapshot ด้วยลายนิ้วมือใบเสนอ ⇒ ok", async () => {
    needSetup(); const p = await mkProd({ currency: "USD" });
    okR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, currency: "USD", amountMinor: 95_000 }), "ราคา USD");
    okR(await prodCall("createExtra", OA(), extraIn(p, { currency: "THB", passThrough: true, paxPrices: { ADULT: 180_000 } })), "อุทยาน THB");
    const dep = rid("dep"); const st0 = new Date("2027-05-10T01:00:00Z");
    await insertRow(pool, "TripDeparture", { id: dep, tenantId: tA, unitId: uA, productId: p.id, optionId: p.opt, localDate: "2027-05-10", startsAt: st0, endsAt: new Date(st0.getTime() + 3 * 86_400_000), status: "OPEN", capacity: 20, cutoffAt: st0, updatedAt: nowD() });
    const line = { productKind: "TRIP", unitId: uA, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: 2 }], extras: [] };
    const qv = await (TR?.quoteTrips as AnyFn)(SC(), { lines: [line] }, {}); const qr = R(qv); if (qr.ok !== true) throw new AssertFail(`quoteTrips: ${fmt(qr)}`);
    const ql = asArr(R(qr.value).lines)[0] ?? {}; const pk = asArr(ql.items).find((i) => i.kind === "EXTRA") ?? {}; // r1: บรรทัดรูปตะกร้า (QuoteLine) = kind/qty/amount.satang
    eq([Number(R(pk.amount).satang) / Number(pk.qty), R(pk.amount).satang, pk.passThrough], [180_000, 360_000, true], `บรรทัดอุทยาน ${fmt(ql).slice(0, 200)}`);
    const sn = R(await (TR?.buildTripBookingSnapshot as AnyFn)(SC(), line, { quotedFingerprint: String(ql.fingerprint) })); okR(sn, "snapshot");
  });
  await st("F-10", "ตัวควบคุม M4: LIVEABOARD + mandatory + PER_PAX_DAY (ดำน้ำลึกรายวัน) ⇒ ok (M4 ห้ามเฉพาะ PER_BOAT_NIGHT)", async () => {
    needSetup(); const p = await mkProd(); okR(await prodCall("createExtra", OA(), extraIn(p, { basis: "PER_PAX_DAY", priceMinor: 20_000 })), "PER_PAX_DAY");
  });
  await st("F-11", "ℹ️ ข้อมูล r1: แถวรายการเสริม LIVEABOARD mandatory + PER_BOAT_NIGHT ที่มีอยู่เดิม (ตรงฐาน) — updateExtra แก้ชื่อ (ไม่ส่ง basis/mandatory) ได้ผลอะไร · ตัวคิดราคาคิดแถวแบบนี้อย่างไร (ต่อการจอง × คืน)", async () => {
    needSetup(); const p = await mkProd(); const id = rid("ex");
    await insertRow(pool, "TripExtra", { id, tenantId: tA, unitId: uA, productId: p.id, kind: "OTHER", basis: "PER_BOAT_NIGHT", mandatory: true, priceMinor: 100_000, currency: "THB", commissionable: false, discountable: false, passThrough: false, taxKind: "VAT7", name: JSON.stringify({ th: "ค่าจอดเรือ" }), active: true, sortOrder: 1, updatedAt: nowD() });
    const r = await prodCall("updateExtra", OA(), { unitId: uA, extraId: id, name: { th: "ค่าจอดเรือ (แก้ชื่อ)" } });
    const v = resolveRaw(mk({ productType: "LIVEABOARD", extras: [{ id: "x_bn", kind: "OTHER", basis: "PER_BOAT_NIGHT", mandatory: true, priceMinor: 100_000, paxPrices: null, currency: "THB", commissionable: false, discountable: false, passThrough: false, taxKind: "VAT7", label: "ค่าจอดเรือ" }], days: 4, nights: 3 }));
    const i = asArr(R(v.value).items).find((x) => x.itemRef === "extra:x_bn") ?? {};
    INFO.push(`F-11: updateExtra (แก้ชื่อแถว M4 เดิม) ⇒ ${r.ok === true ? "ok" : String(r.code)} · คิดราคา qty ${String(i.qty)} amountSatang ${String(i.amountSatang)}`);
  });
  await st2("F-12", "r1 อัตราเปลี่ยนหลังออกใบเสนอ (USD 35.5 → 36.0): snapshot ด้วยลายนิ้วมือเดิม ⇒ PRICE_CHANGED (ไม่ได้อัตราใหม่เงียบ ๆ) · ใบเสนอใหม่: บรรทัดอุทยาน THB ยังเป็น 360,000 สตางค์ตรงตัว (บาทคงที่) · ค่าเคบิน/ที่นั่ง USD แปลงด้วยอัตราใหม่", async () => {
    needSetup(); const p = await mkProd({ currency: "USD" });
    okR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, currency: "USD", amountMinor: 95_000 }), "ราคา USD");
    okR(await prodCall("createExtra", OA(), extraIn(p, { currency: "THB", passThrough: true, paxPrices: { ADULT: 180_000 } })), "อุทยาน THB");
    const dep = rid("dep"); const st0 = new Date("2027-05-10T01:00:00Z");
    await insertRow(pool, "TripDeparture", { id: dep, tenantId: tA, unitId: uA, productId: p.id, optionId: p.opt, localDate: "2027-05-10", startsAt: st0, endsAt: new Date(st0.getTime() + 3 * 86_400_000), status: "OPEN", capacity: 20, cutoffAt: st0, updatedAt: nowD() });
    const line = { productKind: "TRIP", unitId: uA, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: 2 }], extras: [] };
    const quote = async () => { const r = R(await (TR?.quoteTrips as AnyFn)(SC(), { lines: [line] }, {})); okR(r, "quote"); return R(r.value); };
    const q0 = await quote(); const f0 = String((asArr(q0.lines)[0] ?? {}).fingerprint);
    try {
      await setS(tA, "oa", [{ key: "trips.fx.rates", scope: "UNIT", scopeId: uA, value: [{ currency: "USD", rateMicros: 36_000_000 }] }]);
      eq(String(R(await (TR?.buildTripBookingSnapshot as AnyFn)(SC(), line, { quotedFingerprint: f0 })).code), "PRICE_CHANGED", "ลายนิ้วมือเดิม");
      const q1 = await quote(); const pk = asArr((asArr(q1.lines)[0] ?? {}).items).find((i) => i.kind === "EXTRA") ?? {}, seat = asArr((asArr(q1.lines)[0] ?? {}).items).find((i) => i.kind !== "EXTRA") ?? {};
      eq([R(pk.amount).satang, R(q1.fx).rateMicros, R(seat.amount).satang], [360_000, 36_000_000, Math.round((2 * 95_000 * 36_000_000) / 1_000_000)], "ใบเสนอใหม่");
    } finally { await setS(tA, "oa", [{ key: "trips.fx.rates", scope: "UNIT", scopeId: uA, value: [{ currency: "USD", rateMicros: 35_500_000 }] }]); }
  });
  await st2("F-13", "r1 หลายประเภทคน (2 ผู้ใหญ่ ฿1,800 · 1 เด็ก ฿900) บนใบ USD: unitMinor ต่อบรรทัด = ปัดครึ่งขึ้น(บาท × 10⁶ / อัตรา) แยกบรรทัด · amountSatang = บาท × คน ตรงตัว · passThroughSatang รวม = Σ บรรทัด (450,000) · payable = Σ บรรทัด", () => {
    const B = BigInt; const hu = (sat: number, rate: number) => Number((B(sat) * B(1_000_000) * B(2) + B(rate)) / (B(2) * B(rate)));
    const v = P(BASELINE2[5]?.[1] ?? {}); const a = item(v, "extra:x_pk2:ADULT"), c = item(v, "extra:x_pk2:CHILD");
    eq([a.unitMinor, c.unitMinor, a.amountSatang, c.amountSatang, R(v.totals).passThroughSatang], [hu(180_000, 35_500_000), hu(90_000, 35_500_000), 360_000, 90_000, 450_000], "บรรทัด/รวม");
    eq(R(v.totals).payableSatang, items(v).reduce((s2, i) => s2 + Number(i.amountSatang), 0), "payable = Σ บรรทัด");
  });
  await st2("F-14", "r1 เงินเก็บแทน THB บนใบ USD ไม่เข้าฐานคอมมิชชันเอเจนซี่: คอมฯ/ฐานคอมฯ เท่าใบเดียวกันที่ไม่มีค่าอุทยาน · บรรทัดอุทยาน commissionBp 0", () => {
    const base = { ...(BASELINE2[5]?.[1] ?? {}), channel: "AGENT_PORTAL", actor: "AGENT", agency: agencyIn() } as MkO;
    const a = resolveRaw(mk(base)), b = resolveRaw(mk({ ...base, extras: [] }));
    if (a.ok !== true || b.ok !== true) throw new AssertFail(`เอเจนซี่บนใบ USD: ${fmt(a.ok !== true ? a : b)}`);
    const c = (v: Rec) => [R(R(v.value).commission).baseSatang, R(R(v.value).commission).commissionSatang];
    eq(c(a), c(b), "ฐาน/คอมฯ"); eq(item(R(a.value), "extra:x_pk2:ADULT").commissionBp, 0, "commissionBp");
  });
  await st("F-15", "ℹ️ ข้อมูล r1 W05 (ตามที่ผู้สร้างทำ): คำเตือนของใบ USD ที่มีค่าอุทยาน THB ระดับสินค้า vs ระดับหน่วย — บันทึกรหัสคำเตือน", () => {
    const prod = resolveRaw(mk(BASELINE2[5]?.[1] ?? {})), unit = resolveRaw(mk({ ...(BASELINE2[5]?.[1] ?? {}), extras: [{ ...X_PARK, id: "x_pk2", unitLevel: true, paxPrices: { ADULT: 180_000, CHILD: 90_000 } }] }));
    const w = (r: Rec) => asArr(R(r.value).warnings).map((x) => String(x.code)).join(",") || "-";
    INFO.push(`F-15: W05 สินค้า [${w(prod)}] · ระดับหน่วย [${w(unit)}] (ผล ${String(prod.ok)}/${String(unit.ok)})`);
  });
  const unitExtra = (o: Rec = {}): Rec => ({ unitId: uA, productId: null, kind: "OTHER", basis: "PER_BOOKING", mandatory: true, priceMinor: 100_000, name: { th: "ค่าระดับหน่วย" }, ...o });
  const setActive = (id: string, active: boolean) => prodCall("setExtraActive", OA(), { unitId: uA, extraId: id, active });
  const unitExtras = async () => n1(`SELECT count(*)::int AS n FROM "TripExtra" WHERE "unitId" = $1 AND "productId" IS NULL AND basis = 'PER_BOAT_NIGHT' AND mandatory`, [uA]);
  await st2("F-16", "r2 MJ-1 ระดับหน่วย: createExtra (productId null) mandatory + PER_BOAT_NIGHT ⇒ ล้ม ไม่เขียน · updateExtra รายการระดับหน่วยเป็นคู่นี้ ⇒ ล้ม ไม่เปลี่ยน", async () => {
    needSetup(); const n0 = await unitExtras();
    const r = await prodCall("createExtra", OA(), unitExtra({ basis: "PER_BOAT_NIGHT" })); ok(r.ok === false, `สร้างได้: ${fmt(r)}`); eq(await unitExtras(), n0, "ไม่เขียน");
    const id = String(okR(await prodCall("createExtra", OA(), unitExtra()), "รายการปกติ").id);
    ok((await prodCall("updateExtra", OA(), { unitId: uA, extraId: id, basis: "PER_BOAT_NIGHT" })).ok === false, "แก้เป็นคู่ต้องห้ามได้"); eq((await extraRow(id)).basis, "PER_BOOKING", "ไม่เปลี่ยน");
  });
  await st2("F-17", "r2 setExtraActive(true) บนแถว mandatory + PER_BOAT_NIGHT ที่ปิดอยู่ (ระดับหน่วย · ของสินค้า LIVEABOARD — สร้างตรงฐาน) ⇒ ล้ม แถวยังปิด · setExtraActive(false) บนแถวแบบนี้ที่เปิดอยู่ ⇒ ok", async () => {
    needSetup(); const p = await mkProd();
    const mkRaw = async (productId: string | null, active: boolean) => { const id = rid("ex"); await insertRow(pool, "TripExtra", { id, tenantId: tA, unitId: uA, productId, kind: "OTHER", basis: "PER_BOAT_NIGHT", mandatory: true, priceMinor: 100_000, currency: "THB", commissionable: false, discountable: false, passThrough: false, taxKind: "VAT7", name: JSON.stringify({ th: "ค่าจอดเรือ" }), active, sortOrder: 1, updatedAt: nowD() }); return id; };
    const act = async (id: string) => (await q<{ a: boolean }>(`SELECT active AS a FROM "TripExtra" WHERE id = $1`, [id]))[0]?.a;
    for (const [n, pid] of [["ระดับหน่วย", null], ["สินค้า LIVEABOARD", p.id]] as const) { const id = await mkRaw(pid, false); ok((await setActive(id, true)).ok === false, `${n}: เปิดได้`); eq(await act(id), false, `${n}: ยังปิด`); }
    const on = await mkRaw(null, true); okR(await setActive(on, false), "ปิด"); eq(await act(on), false, "ปิดแล้ว");
  });
  await st("F-18", "r2 ทัวร์ธรรมดา/ระดับหน่วยไม่กระทบ: รายการระดับหน่วยที่ไม่ใช่คู่ต้องห้าม สร้าง/แก้/ปิด/เปิดได้ · PER_BOAT_NIGHT ไม่บังคับ (ระดับหน่วย) สร้างได้", async () => {
    needSetup(); const id = String(okR(await prodCall("createExtra", OA(), unitExtra({ mandatory: false, kind: "EQUIPMENT" })), "สร้าง").id);
    okR(await prodCall("updateExtra", OA(), { unitId: uA, extraId: id, priceMinor: 120_000 }), "แก้"); okR(await setActive(id, false), "ปิด"); okR(await setActive(id, true), "เปิด");
    okR(await prodCall("createExtra", OA(), unitExtra({ mandatory: false, basis: "PER_BOAT_NIGHT" })), "PER_BOAT_NIGHT ไม่บังคับ");
  });
  await st("F-19", "r2 ผลคิดราคาของแถว mandatory + PER_BOAT_NIGHT เดิม (ตัวคิดล้วน) ไม่เปลี่ยน: qty = คืน (3) · 300,000 สตางค์ (เท่าผลรอบ r1 F-11) · PC-8 ค่าหลังใบเดิม", () => {
    const v = resolveRaw(mk({ productType: "LIVEABOARD", extras: [{ id: "x_bn", kind: "OTHER", basis: "PER_BOAT_NIGHT", mandatory: true, priceMinor: 100_000, paxPrices: null, currency: "THB", commissionable: false, discountable: false, passThrough: false, taxKind: "VAT7", label: "ค่าจอดเรือ" }], days: 4, nights: 3 }));
    const i = asArr(R(v.value).items).find((x) => x.itemRef === "extra:x_bn") ?? {}; eq([i.qty, i.amountSatang], [3, 300_000], "บรรทัด");
  });
  groupLine("F");

  // ═══════════════ X พร้อมกัน ═══════════════
  section("X", "สองการเชื่อมต่อจริง + ผู้รอล็อก: setPrice ∥ updateCabinType / setCabinTypeStatus / setProductVessel · ราคาใหม่ ∥ ใบเสนอเดิม");
  const priceRowsOtherVessel = async (productId: string) => n1(`SELECT count(*)::int AS n FROM "TripPrice" pr JOIN "TripProduct" p ON p.id = pr."productId" JOIN "VesselCabinType" t ON t.id = pr."cabinTypeId" WHERE p.id = $1 AND t."vesselId" IS NOT NULL AND t."vesselId" IS DISTINCT FROM p."vesselId"`, [productId]);
  await st2("X-1", "P1 setPrice ∥ ย้ายประเภทไปเรือลำอื่น (ตัวขวางถือแถวประเภท FOR UPDATE แบบ updateCabinType แล้วเปลี่ยน vesselId ⇒ COMMIT) ⇒ setPrice รอ (ผู้รอ ≥ 1) แล้วได้ CABIN_TYPE_OTHER_VESSEL · ไม่มีแถวราคาชี้ประเภทของเรือลำอื่น · ไม่มี 40P01", async () => {
    needSetup(); const v = await mkVes(), w = await mkBareVes(); const p = await mkProd({ vesselId: v.vessel }); // r1: เรือปลายทางไม่มีรหัส S (ไม่ชน unique ของตัวขวางเอง)
    const b = await blocker(`SELECT id FROM "VesselCabinType" WHERE id = $1 FOR UPDATE`, [v.types.S]); let r: Rec = {};
    try { const ps = setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: v.types.S, currency: "THB", amountMinor: 1_000_000 }); await mustWait(b, 1); await b.query(`UPDATE "VesselCabinType" SET "vesselId" = $2 WHERE id = $1`, [v.types.S, w.vessel]); await release(b); r = await withTimeout(ps, 30_000, "setPrice"); } finally { await release(b); }
    failR(r, "VALIDATION", "หลังย้าย", "CABIN_TYPE_OTHER_VESSEL"); eq(await priceRowsOtherVessel(p.id), 0, "แถวชี้เรือลำอื่น");
  });
  await st2("X-2", "setPrice ∥ ประเภทถูก ARCHIVED (ตัวขวางถือ FOR UPDATE แล้วตั้ง ARCHIVED ⇒ COMMIT) ⇒ setPrice รอแล้วได้ CABIN_TYPE_ARCHIVED · ไม่มีแถว", async () => {
    needSetup(); const v = await mkVes(); const p = await mkProd({ vesselId: v.vessel });
    const b = await blocker(`SELECT id FROM "VesselCabinType" WHERE id = $1 FOR UPDATE`, [v.types.M]); let r: Rec = {};
    try { const ps = setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: v.types.M, currency: "THB", amountMinor: 1_000_000 }); await mustWait(b, 1); await b.query(`UPDATE "VesselCabinType" SET status = 'ARCHIVED' WHERE id = $1`, [v.types.M]); await release(b); r = await withTimeout(ps, 30_000, "setPrice"); } finally { await release(b); }
    failR(r, "VALIDATION", "หลัง ARCHIVED", "CABIN_TYPE_ARCHIVED"); eq((await pricesOf(p.id)).length, 0, "ไม่มีแถว");
  });
  await st2("X-3", "setPrice เคบินของเรือ A ∥ setProductVessel → เรือ B (คิวที่แถวสินค้า · ตัวขวาง FOR UPDATE · ผู้รอ 2): (ก) เปลี่ยนเรือก่อน ⇒ setPrice CABIN_TYPE_OTHER_VESSEL · (ข) setPrice ก่อน ⇒ ราคาเข้า แล้วเปลี่ยนเรือได้พร้อมคำเตือน CABIN_PRICES_OTHER_VESSEL n 1 · ไม่มี 40P01", async () => {
    needSetup(); const spv = LVI.mod?.setProductVessel; if (typeof spv !== "function") throw new AssertFail("ไม่มี setProductVessel");
    const run = async (first: "spv" | "price") => {
      const a = await mkVes(), bv = await mkVes(); const p = await mkProd({ vesselId: a.vessel });
      const sp = () => setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: a.types.D, currency: "THB", amountMinor: 3_290_000 });
      const sv = () => (spv as AnyFn)(OA(), { unitId: uA, productId: p.id, vesselId: bv.vessel }, { now: BKK("2027-03-01", "10:00") }) as Promise<Rec>;
      const b = await blocker(`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]); let x: Rec = {}, y: Rec = {};
      try { const f1 = first === "spv" ? sv() : sp(); await mustWait(b, 1); const f2 = first === "spv" ? sp() : sv(); await mustWait(b, 2); await release(b); [x, y] = await withTimeout(Promise.all([f1, f2]), 30_000, "แข่ง"); } finally { await release(b); }
      ok(!/40P01|deadlock/i.test(JSON.stringify([x, y])), "40P01"); return first === "spv" ? { rs: R(x), rp: R(y), p } : { rp: R(x), rs: R(y), p };
    };
    const g1 = await run("spv"); okR(g1.rs, "(ก) เปลี่ยนเรือ"); failR(g1.rp, "VALIDATION", "(ก) setPrice", "CABIN_TYPE_OTHER_VESSEL"); eq(await priceRowsOtherVessel(g1.p.id), 0, "(ก) แถวชี้เรือลำอื่น");
    const g2 = await run("price"); okR(g2.rp, "(ข) setPrice"); okR(g2.rs, "(ข) เปลี่ยนเรือ"); eq(asArr(g2.rs.warnings).find((w) => w.code === "CABIN_PRICES_OTHER_VESSEL")?.n, 1, "(ข) คำเตือน");
  });
  await st2("X-4", "P1 ลำดับกลับ (มติรอบ 3 ข้อ 1 · ด่าน): (ก) ราคาเคบินของประเภทใช้ร่วมเข้าก่อน → updateCabinType ย้ายประเภทไปเป็นเฉพาะเรือลำอื่น ⇒ CABIN_TYPE_IN_USE ประเภทไม่เปลี่ยน · (ข) ย้ายก่อน → setPrice ⇒ CABIN_TYPE_OTHER_VESSEL · ทั้งสองลำดับไม่มีแถวราคาชี้ประเภทของเรือลำอื่น", async () => {
    needSetup(); const f = VES?.updateCabinType as AnyFn;
    const v = await mkVes(), w = await mkBareVes(); const p = await mkProd({ vesselId: v.vessel }); const sh = await mkType({ vesselId: null });
    okR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: sh, currency: "THB", amountMinor: 1_000_000 }), "(ก) ราคา");
    const r2 = R(await f(OA(), { unitId: uA, cabinTypeId: sh, expectedUpdatedAt: await typeUa(sh), vesselId: w.vessel }));
    eq([r2.ok, r2.code, (await q<{ v: string | null }>(`SELECT "vesselId" AS v FROM "VesselCabinType" WHERE id = $1`, [sh]))[0]?.v, await priceRowsOtherVessel(p.id)], [false, "CABIN_TYPE_IN_USE", null, 0], "(ก)");
    const v2 = await mkVes(), w2 = await mkBareVes(); const p2 = await mkProd({ vesselId: v2.vessel }); const sh2 = await mkType({ vesselId: null });
    okR(R(await f(OA(), { unitId: uA, cabinTypeId: sh2, expectedUpdatedAt: await typeUa(sh2), vesselId: w2.vessel })), "(ข) ย้าย");
    failR(await setPrice({ productId: p2.id, paxTypeId: p2.pt.ADULT, cabinTypeId: sh2, currency: "THB", amountMinor: 1_000_000 }), "VALIDATION", "(ข) ราคา", "CABIN_TYPE_OTHER_VESSEL");
    eq(await priceRowsOtherVessel(p2.id), 0, "(ข) แถวชี้เรือลำอื่น");
  });
  await st("X-5", "แก้ราคา ∥ ใบเสนอเดิม (สินค้าไม่ผูกเรือ · ทางเดิม): ใบเสนอ → แก้ราคา ⇒ snapshot ด้วยลายนิ้วมือเดิม PRICE_CHANGED · ใบเสนอใหม่ได้ราคาใหม่ · ใบเสนอที่ไม่มีการแก้ ⇒ snapshot ok (ใบเสนอก่อนใบผ่าน)", async () => {
    needSetup(); const p = await mkProd({ type: "TOUR" }); okR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, currency: "THB", amountMinor: 350_000 }), "ราคา");
    const dep = rid("dep"); const s0 = new Date("2027-05-10T01:00:00Z");
    await insertRow(pool, "TripDeparture", { id: dep, tenantId: tA, unitId: uA, productId: p.id, optionId: p.opt, localDate: "2027-05-10", startsAt: s0, endsAt: new Date(s0.getTime() + 8 * 3_600_000), status: "OPEN", capacity: 20, cutoffAt: s0, updatedAt: nowD() });
    const line = { productKind: "TRIP", unitId: uA, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: 2 }], extras: [] };
    const fp = async () => { const r = R(await (TR?.quoteTrips as AnyFn)(SC(), { lines: [line] }, {})); okR(r, "quote"); return String((asArr(R(r.value).lines)[0] ?? {}).fingerprint); };
    const f0 = await fp(); okR(R(await (TR?.buildTripBookingSnapshot as AnyFn)(SC(), line, { quotedFingerprint: f0 })), "ใบเสนอเดิมไม่แก้ ⇒ ok");
    okR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, currency: "THB", amountMinor: 360_000 }), "แก้ราคา");
    eq(String(R(await (TR?.buildTripBookingSnapshot as AnyFn)(SC(), line, { quotedFingerprint: f0 })).code), "PRICE_CHANGED", "ใบเสนอเดิมหลังแก้");
    ok((await fp()) !== f0, "ใบเสนอใหม่ไม่เปลี่ยน");
  });
  await st2("X-6", "setPrice แถว ADULT ของเคบิน D (ได้คิวก่อน) ∥ applyCabinBasePrices (ตัวขวางถือแถวสินค้า · ผู้รอ 2) ⇒ D ถูกข้าม EXISTS (m7 ใต้ล็อก) · ไม่มีแถวไม่ระบุคนของ D · M S สร้าง · ไม่มี 40P01", async () => {
    needSetup(); const v = await mkVes(); const p = await mkProd({ vesselId: v.vessel });
    const b = await blocker(`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]); let rs: Rec = {}, ra: Rec = {};
    try { const ps = setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: v.types.D, currency: "THB", amountMinor: 3_000_000 }); await mustWait(b, 1); const pa = apply(OA(), { unitId: uA, productId: p.id }); await mustWait(b, 2); await release(b); [rs, ra] = await withTimeout(Promise.all([ps, pa]), 30_000, "แข่ง"); } finally { await release(b); }
    okR(rs, "setPrice"); okR(ra, "apply"); ok(!/40P01|deadlock/i.test(JSON.stringify([rs, ra])), "40P01");
    eq([skippedOf(ra).includes(`${v.types.D}:EXISTS`), (await pricesOf(p.id)).filter((x) => x.c === v.types.D).map((x) => x.p)], [true, [p.pt.ADULT]], "D");
    ok([v.types.M, v.types.S].every((x) => createdIds(ra).includes(x ?? "")), `M S ${fmt(ra.created)}`);
  });
  groupLine("X");

  // ═══════════════ T แยกร้าน/สิทธิ์ ═══════════════
  section("T", "แยกร้าน/หน่วย (setPrice · applyCabinBasePrices ครอบใน B-5)");
  await st2("T-1", "ร้าน B (SellCtx ร้าน B) setPrice บนสินค้า A ด้วยประเภทของ A ⇒ NOT_FOUND · สินค้า B ผูกเรือ B ใช้ประเภทของ A ⇒ NOT_FOUND · ไม่มีแถวของ A เปลี่ยน", async () => {
    const { p, v } = need(); const n0 = (await pricesOf(p.id)).length;
    await mkUser("ob2", tB, "OWNER", ["*"], {});
    failR(await setPrice({ productId: p.id, paxTypeId: p.pt.ADULT, cabinTypeId: v.types.D, currency: "THB", amountMinor: 1 }, SC(tB, uB, "ob2")), "NOT_FOUND", "สินค้า A");
    const vb = await mkVes(tB, uB); const pb = await mkProd({ t: tB, u: uB, vesselId: vb.vessel });
    failR(await setPrice({ productId: pb.id, paxTypeId: pb.pt.ADULT, cabinTypeId: v.types.D, currency: "THB", amountMinor: 1 }, SC(tB, uB, "ob2")), "NOT_FOUND", "ประเภทของ A");
    eq((await pricesOf(p.id)).length, n0, "ไม่เปลี่ยน");
  });
  groupLine("T");

  // ═══════════════ E ปิดท้าย ═══════════════
  section("E", "ปิดท้าย");
  await st("E-1", "[net] ไม่มีการยิงเครือข่ายออก", () => eq(NET, [], "กับดัก"));
  await st("E-2", "[db] ลบร้านชั่วคราว ⇒ ไม่เหลือร้าน/Vessel*/TripPrice/TripExtra/ผู้ใช้ของชุด", async () => {
    const ids = [...tenantIds]; await cleanupTenants(ids); await cleanupUsers();
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    for (const t of ["Vessel", "VesselCabinType", "TripPrice", "TripExtra", "TripProduct"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [ids]), 0, `${t} ค้าง`);
    eq(await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), 0, "ผู้ใช้ค้าง"); tenantIds.length = 0;
  });
  groupLine("E");
  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1;
} finally {
  try { if (tenantIds.length) await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.3 a2 · ราคาเคบิน · applyCabinBasePrices · ค่าบังคับ/สกุล =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
