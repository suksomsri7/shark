"use server";
// ─────────────────────────────────────────────────────────────
// TRIPS L1.4 b1/b2 ▸ server action ของจอผังเตียงของรอบ (ฉาก B1 B2 B3 · b2: B4 แยกเตียง/แชร์ · B4c ยืนยันแชร์ · ภาพ 08b · ใบ L1.4-current §6)
// 🔴 ร้าน/หน่วย/ผู้กระทำมาจาก session (requireUnit) เสมอ · ตรวจสิทธิ์ก่อนเรียกบริการ · ไม่รับเวลา/ราคา/ผู้กระทำจาก client
// 🔴 บรรทัดขาย (สินค้า · ตัวเลือก · เคบิน · เตียงเสริม) ประกอบที่นี่จากผังของรอบที่บริการอ่าน — client ส่งแค่ id เคบิน + จำนวนคน ·
//    id ที่ไม่ใช่ของรอบ/ร้านถูกบริการกรอง (resolveLineBerths) · ราคามาจาก quoteTrips เท่านั้น
// 🔴 ข้อมูลเข้า client ตัดตามสิทธิ์ที่นี่ (เลขจอง/เพศรายเตียง = ค่าที่บริการตั้ง null ตามสิทธิ์แล้ว · ไม่ส่ง userId ผู้ถือ · ไม่ส่งช่องเกิน)
// 🔴 วันเวลาจัดตามโซนของร้านที่นี่ (ฝั่งเซิร์ฟเวอร์) — client ไม่ใช้ Intl/Date จัดรูปวัน
// 🔴 b2 เพศ (§4.7 ⚖️): เพศที่พนักงานกรอกรับเฉพาะ action ถือ/จองเลย แล้วส่งต่อบรรทัด BERTH ของบริการทันที (ไม่เก็บ · ไม่ log · ไม่ส่งตอนขอราคา) ·
//    ผังที่ส่งเข้า client ตัด shareSex/allowedSex/why/จำนวนผู้ไม่ทราบเพศ อีกชั้นเมื่อผู้ดูไม่มี trips.passenger.view (บริการตัดแล้ว — ซ้ำเพื่อกันพลาด)
// ไม่มีบริการใหม่: loadBerthMapAction · previewCabinPricesAction · quoteTrips · holdTrips/confirmTrips/bookTripsNow (ผ่าน action เดิม) · extendHold/releaseHold (ผ่าน action เดิม)
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { tenantDb } from "@/lib/core/db";
import { ForbiddenError, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { getDeparture, quoteTrips } from "@/lib/modules/trips";
import { loadBerthMapAction } from "@/lib/modules/trips/liveaboard/berths-actions";
import { previewCabinPricesAction } from "@/lib/modules/trips/liveaboard/trips-actions";
import { bookTripsNowAction, confirmTripsAction, holdTripsAction } from "@/lib/modules/trips/booking-actions";
import { extendHoldAction, releaseHoldAction } from "@/lib/modules/trips/capacity-actions";
import type { BerthC, BerthMapC, BookResult, CabinPick, CabinShare, ExtendResult, Fail, HoldC, HoldResult, L10n, LoadResult, LocalAt, PrepareResult, QuoteResult, ReleaseResult, ShareSex, SplitC } from "@/components/trips/berths/berth-types";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const KEY_RE = /^[A-Za-z0-9_-]{8,90}$/;
const idOf = (v: unknown): string | null => (typeof v === "string" && ID_RE.test(v) ? v : null);
const FORBIDDEN: Fail = { ok: false, code: "FORBIDDEN" };
const INVALID: Fail = { ok: false, code: "VALIDATION", reason: "INVALID_INPUT" };
const DEFAULT_TZ = "Asia/Bangkok";

function memberOf(auth: Awaited<ReturnType<typeof requireUnit>>["auth"]): MembershipCtx {
  const p = auth.active.permissions;
  return { role: auth.active.role, unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [], permissions: isRec(p) ? p : {} };
}
async function session(unitSlug: string) {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  const m = memberOf(auth);
  const has = (action: string) => evaluate(m, { module: "trips", action, unitId: unit.id });
  const sell = { tenantId: auth.active.tenantId, unitId: unit.id, channel: "COUNTER" as const, actor: { kind: "STAFF" as const, userId: auth.user.id }, locale: "th" as const };
  return { auth, unit, has, sell, tz: tzOf(unit.settings) };
}
function tzOf(settings: unknown): string {
  const raw = isRec(settings) ? settings.timezone : undefined;
  return typeof raw === "string" && raw.trim() ? raw.trim() : DEFAULT_TZ;
}
/** เวลา ISO → วันที่/เวลาท้องถิ่นของร้าน (ฝั่งเซิร์ฟเวอร์เท่านั้น) */
function localAt(iso: string | Date, tz: string): LocalAt {
  const d = iso instanceof Date ? iso : new Date(iso);
  const fmt = (zone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  let f: Intl.DateTimeFormat;
  try {
    f = fmt(tz);
  } catch {
    f = fmt(DEFAULT_TZ);
  }
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { ymd: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}` };
}
const l10n = (v: unknown): L10n => {
  if (typeof v === "string") return { th: v, en: v };
  const r = isRec(v) ? v : {};
  const th = typeof r.th === "string" ? r.th : "";
  const en = typeof r.en === "string" ? r.en : "";
  return { th: th || en, en: en || th };
};
/** ผลล้มของบริการ → รูปของจอ (รหัส · เหตุ · ข้อความบริการ · details ที่จอใช้เท่านั้น) */
function failOf(r: unknown): Fail {
  const x = isRec(r) ? r : {};
  const d = isRec(x.details) ? x.details : {};
  const reason = typeof d.reason === "string" ? d.reason : undefined;
  const keep: Rec = {};
  if (Array.isArray(d.previous)) keep.previous = d.previous.filter(isRec).map((p) => ({ holdId: String(p.holdId ?? ""), payableMinor: Number(p.payableSatang ?? 0) }));
  if (isRec(d.quote)) {
    const q = d.quote;
    const pay = isRec(q.totals) && isRec(q.totals.payable) ? q.totals.payable : null;
    keep.quote = { quoteId: String(q.quoteId ?? ""), expiresAt: String(q.expiresAt ?? ""), payableMinor: pay ? Number(pay.minor ?? pay.satang ?? 0) : null, currency: pay ? String(pay.currency ?? "THB") : "THB" };
  }
  if (typeof d.status === "string") keep.status = d.status;
  // BERTH_TAKEN ของพนักงาน: status เป็นอาร์เรย์ต่อเตียง ⇒ BLOCKED ถ้ามีเตียงปิด (ข้อความ "เตียงนี้ปิดขาย")
  else if (Array.isArray(d.status)) keep.status = d.status.includes("BLOCKED") ? "BLOCKED" : String(d.status[0] ?? "");
  // b2: SHARE_NEEDS_SHOP.why (หัวข้อกล่องยืนยันแชร์ B4c) — ไม่ใช่ค่าเพศ · details อื่นของผลแชร์ไม่ส่ง
  if (d.why === "UNKNOWN_SEX" || d.why === "SHOP_CONFIRM" || d.why === "UNSPECIFIED") keep.why = d.why;
  if (isRec(d.impacts)) keep.split = splitOf(d.impacts);
  return { ok: false, code: typeof x.code === "string" ? x.code : "UNKNOWN", ...(typeof x.messageTh === "string" ? { messageTh: x.messageTh } : typeof x.message === "string" ? { messageTh: x.message } : {}), ...(reason ? { reason } : {}), ...(Object.keys(keep).length ? { details: keep } : {}) };
}
function splitOf(s: unknown): SplitC | null {
  if (!isRec(s)) return null;
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter(isRec) : []);
  return {
    bookings: Number(s.bookings ?? 0),
    repeatedFees: arr(s.repeatedFees).map((f) => ({ name: typeof f.name === "string" ? f.name : "", perBookingMinor: Number(f.perBookingMinor ?? 0), extraBookings: Number(f.extraBookings ?? 0), repeatedMinor: Number(f.repeatedMinor ?? 0) })),
    groupRulesLost: arr(s.groupRulesLost).map((g) => ({ kind: String(g.kind ?? ""), estimatedLostMinor: Number(g.estimatedLostMinor ?? 0) })),
    promoSingleBooking: s.promoSingleBooking === true,
  };
}
const minorOf = (m: unknown): number => (isRec(m) ? Number(m.minor ?? m.satang ?? 0) : 0);

// ═══════════════ B1: โหลดผัง ═══════════════
type VM = {
  header: Rec;
  summary: BerthMapC["summary"];
  decks: { deckId: string; name: unknown; cabins: Rec[] }[];
  paxTypes: { id: string; code: string; label: unknown; countsCapacity: boolean }[];
  holdDurations: BerthMapC["holdDurations"];
  can?: BerthMapC["can"];
};
/** ผังดิบของบริการ (ผ่าน action เดิม · ตรวจสิทธิ์ดูที่นั่น) — ไม่มีสิทธิ์ ⇒ FORBIDDEN */
async function rawMap(unitSlug: string, departureId: string): Promise<{ ok: true; vm: VM } | Fail> {
  try {
    const r = (await loadBerthMapAction(unitSlug, { departureId })) as Rec;
    if (r.ok !== true) return failOf(r);
    return { ok: true, vm: r.value as VM };
  } catch (e) {
    if (e instanceof ForbiddenError) return FORBIDDEN;
    throw e;
  }
}
/** อนุพันธ์แชร์ของเคบินที่ส่งเข้า client — ผู้ไม่มี trips.passenger.view ได้เฉพาะ mode · switchOn · needsShop (r1 MINOR 2 · OQ272) */
function shareC(v: unknown, canPax: boolean): CabinShare {
  const x = isRec(v) ? v : {};
  const base = { mode: typeof x.mode === "string" ? x.mode : "", needsShop: x.needsShop === true, switchOn: x.switchOn === true };
  if (!canPax) return { ...base, allowedSex: null, unknownSexOccupants: null };
  return {
    ...base,
    allowedSex: x.allowedSex === "M" || x.allowedSex === "F" ? x.allowedSex : null,
    ...(x.why === "UNKNOWN_SEX" || x.why === "SHOP_CONFIRM" || x.why === "UNSPECIFIED" ? { why: x.why } : {}),
    unknownSexOccupants: typeof x.unknownSexOccupants === "number" ? x.unknownSexOccupants : null,
  };
}
function shape(vm: VM, tz: string, optionId: string | null, prices: BerthMapC["prices"], now: Date): BerthMapC {
  const holds: Record<string, HoldC> = {};
  const canPax = vm.can?.viewPassengers === true;
  const decks = vm.decks.map((dk) => ({
    deckId: dk.deckId,
    name: l10n(dk.name),
    cabins: dk.cabins.map((c) => {
      const berths = (Array.isArray(c.berths) ? c.berths : []).filter(isRec).map((b): BerthC => {
        const h = isRec(b.hold) ? b.hold : null;
        if (h && typeof h.holdId === "string" && !holds[h.holdId]) {
          const q = isRec(h.quoted) ? h.quoted : null;
          const pax = q && Array.isArray(q.pax) ? q.pax.filter((x): x is unknown[] => Array.isArray(x) && x.length === 2).map((x) => ({ paxTypeId: String(x[0]), qty: Number(x[1]) })) : [];
          const by = isRec(h.heldBy) ? h.heldBy : null;
          holds[h.holdId] = {
            holdId: h.holdId,
            basketId: typeof h.basketId === "string" ? h.basketId : null,
            // SHOP_CONFIRM ที่ต่ออายุไม่ได้ = ผูกการจองแล้ว (extendable ของบริการ) — ผู้ไม่มีสิทธิ์ดูการจองได้แค่ธงนี้ ไม่ได้เลข
            hasBooking: typeof h.bookingId === "string" || typeof h.bookingCode === "string" || (h.extendable === false && h.purpose === "SHOP_CONFIRM"),
            bookingCode: typeof h.bookingCode === "string" ? h.bookingCode : null,
            bookingId: typeof h.bookingId === "string" ? h.bookingId : null,
            purpose: String(h.purpose ?? ""),
            expiresAt: String(h.expiresAt ?? ""),
            expires: localAt(String(h.expiresAt ?? now.toISOString()), tz),
            extendable: h.extendable === true,
            unitIds: Array.isArray(h.holdUnitIds) ? h.holdUnitIds.map(String) : [],
            heldBy: by && typeof by.displayName === "string" && by.displayName ? by.displayName : null,
            heldAt: typeof h.heldAt === "string" ? localAt(h.heldAt, tz) : null,
            quoted: q ? { pax, payableMinor: Number(q.payableSatang ?? 0) } : null,
          };
        }
        const bk = isRec(b.booking) ? b.booking : null;
        return {
          unitId: String(b.unitId),
          code: String(b.code ?? ""),
          bedKind: String(b.bedKind ?? ""),
          status: String(b.status ?? ""),
          ...(b.blockedReason === "PLAN" || b.blockedReason === "PINNED" ? { blockedReason: b.blockedReason as "PLAN" | "PINNED" } : {}),
          ...(h && typeof h.holdId === "string" ? { holdId: h.holdId } : {}),
          ...(bk ? { booking: { bookingId: String(bk.bookingId), code: String(bk.code) } } : {}),
          ...(canPax && "shareSex" in b ? { shareSex: typeof b.shareSex === "string" ? b.shareSex : null } : {}),
        };
      });
      return {
        cabinId: String(c.cabinId),
        code: String(c.code ?? ""),
        cabinTypeId: String(c.cabinTypeId ?? ""),
        typeName: l10n(c.cabinTypeName),
        bedType: String(c.bedType ?? ""),
        sellPerBerth: c.sellPerBerth === true,
        nMain: Number(c.nMain ?? 0),
        nExtra: Number(c.nExtra ?? 0),
        sale: c.sale as BerthMapC["decks"][number]["cabins"][number]["sale"],
        share: shareC(c.share, canPax),
        berths,
      };
    }),
  }));
  const h = vm.header;
  const can = vm.can ?? { hold: false, release: false, extend: false, confirm: false, viewBookings: false, viewPassengers: false };
  return {
    header: {
      departureId: String(h.departureId),
      productId: String(h.productId),
      optionId,
      title: l10n(h.productTitle),
      status: String(h.status ?? ""),
      start: localAt(String(h.startsAt), tz),
      end: localAt(String(h.endsAt), tz),
      vesselName: l10n(h.vesselName),
      version: typeof h.version === "number" ? h.version : null,
      versionId: String(h.versionId ?? ""),
      tz,
      homePort: typeof h.homePort === "string" && h.homePort ? h.homePort : null,
    },
    summary: { ...vm.summary, sharedOpen: (Array.isArray(vm.summary.sharedOpen) ? vm.summary.sharedOpen : []).map((x) => ({ cabinId: x.cabinId, cabinCode: x.cabinCode, freeBerths: x.freeBerths, needsShop: x.needsShop, allowedSex: canPax ? x.allowedSex : null })) },
    decks,
    holds,
    paxTypes: vm.paxTypes.map((p) => ({ id: p.id, code: p.code, label: l10n(p.label), countsCapacity: p.countsCapacity })),
    holdDurations: vm.holdDurations,
    can,
    prices,
    nowIso: now.toISOString(),
    now: localAt(now, tz),
  };
}
async function pricesOf(unitSlug: string, departureId: string): Promise<BerthMapC["prices"]> {
  try {
    const r = (await previewCabinPricesAction(unitSlug, { departureId })) as Rec;
    if (r.ok !== true || !Array.isArray(r.rows)) return null;
    const byType: Record<string, Record<string, number | null>> = {};
    for (const row of r.rows.filter(isRec)) {
      const cells: Record<string, number | null> = {};
      for (const c of (Array.isArray(row.cells) ? row.cells : []).filter(isRec)) cells[String(c.paxTypeId)] = typeof c.unitMinor === "number" ? c.unitMinor : null;
      byType[String(row.cabinTypeId)] = cells;
    }
    return { currency: String(r.currency ?? "THB"), byType };
  } catch {
    return null;
  }
}
async function optionOf(s: Awaited<ReturnType<typeof session>>, departureId: string): Promise<string | null> {
  try {
    const r = (await getDeparture({ tenantId: s.auth.active.tenantId, actorUserId: s.auth.user.id }, { unitId: s.unit.id, departureId })) as Rec;
    return r.ok === true && isRec(r.departure) && typeof r.departure.optionId === "string" ? r.departure.optionId : null;
  } catch {
    return null;
  }
}

/** ผังของรอบสำหรับจอ (B1) — { departureId } */
export async function loadBerthsAction(unitSlug: string, input: unknown): Promise<LoadResult> {
  const departureId = idOf(isRec(input) ? input.departureId : undefined);
  if (!departureId) return { ok: false, code: "NOT_FOUND" };
  const s = await session(unitSlug);
  const raw = await rawMap(unitSlug, departureId);
  if (!raw.ok) return raw;
  const [optionId, prices] = await Promise.all([optionOf(s, departureId), pricesOf(unitSlug, departureId)]);
  return { ok: true, map: shape(raw.vm, s.tz, optionId, prices, new Date()) };
}

// ═══════════════ B2: ประกอบบรรทัด · ราคา · ถือ · จองเลย ═══════════════
type Line = { productKind: "TRIP"; unitId: string; productId: string; slotId: string; optionId?: string; pax: { paxTypeId: string; qty: number }[]; wholeCabinIds: string[]; unitIds?: string[]; extraBerthPaxTypeId?: string; berthSex?: { unitId: string; sex: ShareSex }[]; confirmShare?: true };
type Built = { ok: true; lines: Line[]; cabinCodes: string[][] } | Fail;

function picksOf(v: unknown): CabinPick[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > 20) return null;
  const out: CabinPick[] = [];
  for (const x of v) {
    if (!isRec(x)) return null;
    const cabinId = idOf(x.cabinId);
    if (!cabinId || !Array.isArray(x.pax) || x.pax.length > 20) return null;
    const pax: CabinPick["pax"] = [];
    for (const p of x.pax) {
      if (!isRec(p) || !idOf(p.paxTypeId) || !Number.isInteger(p.qty) || Number(p.qty) < 0 || Number(p.qty) > 50) return null;
      if (Number(p.qty) > 0) pax.push({ paxTypeId: String(p.paxTypeId), qty: Number(p.qty) });
    }
    const extra = Array.isArray(x.extraUnitIds) ? x.extraUnitIds : [];
    if (extra.length > 4 || extra.some((e) => !idOf(e))) return null;
    const ep = x.extraPaxTypeId === undefined || x.extraPaxTypeId === null || x.extraPaxTypeId === "" ? undefined : idOf(x.extraPaxTypeId);
    if (ep === null) return null;
    if (x.mode === "BERTH") {
      // b2 แยกเตียง: เตียงหลักที่เลือก (1–20 · ไม่ซ้ำ) · เพศต่อเตียงเฉพาะเตียงที่เลือก (M/F/X) · ไม่มีเตียงเสริม
      const { unitIds: rawUnits } = x; // (ชื่อ unitIds ของบรรทัด = id เตียง TripUnit · ไม่ใช่หน่วยธุรกิจ)
      const units = Array.isArray(rawUnits) ? rawUnits : [];
      if (units.length < 1 || units.length > 20 || units.some((u) => !idOf(u)) || new Set(units).size !== units.length || extra.length || ep) return null;
      const sexIn = x.berthSex === undefined ? [] : Array.isArray(x.berthSex) ? x.berthSex : null;
      if (!sexIn || sexIn.length > units.length) return null;
      const sex: { unitId: string; sex: ShareSex }[] = [];
      for (const v of sexIn) {
        if (!isRec(v) || !units.includes(v.unitId) || (v.sex !== "M" && v.sex !== "F" && v.sex !== "X") || sex.some((z) => z.unitId === v.unitId)) return null;
        sex.push({ unitId: String(v.unitId), sex: v.sex });
      }
      if (x.confirmShare !== undefined && x.confirmShare !== true) return null;
      out.push({ cabinId, pax, extraUnitIds: [], mode: "BERTH", unitIds: units.map(String), ...(sex.length ? { berthSex: sex } : {}), ...(x.confirmShare === true ? { confirmShare: true as const } : {}) });
      continue;
    }
    out.push({ cabinId, pax, extraUnitIds: extra.map(String), ...(ep ? { extraPaxTypeId: ep } : {}) });
  }
  return new Set(out.map((p) => p.cabinId)).size === out.length ? out : null;
}
/**
 * บรรทัดขายจากผังของรอบ: เหมาเคบิน = หนึ่งบรรทัดต่อประเภทเคบิน (MIXED_CABIN_TYPES) · คนรวมของห้องในบรรทัด · สินค้า/ตัวเลือกจากรอบ (ไม่ใช่จาก client)
 * b2 แยกเตียง = หนึ่งบรรทัดต่อห้อง (unitIds เตียงหลักของห้องนั้นบนผังนี้ · กติกาแชร์ตัดสินต่อบรรทัดที่บริการ) · withShare=false (ขอราคา) ⇒ ไม่ใส่เพศ/ยืนยันแชร์
 */
function linesOf(map: BerthMapC, unitId: string, picks: CabinPick[], withShare: boolean): Built {
  const cabins = new Map(map.decks.flatMap((d) => d.cabins).map((c) => [c.cabinId, c]));
  const groups = new Map<string, { cabins: string[]; codes: string[]; pax: Map<string, number>; extra: string[]; extraPax?: string }>();
  const berthLines: Line[] = [];
  const berthCodes: string[][] = [];
  for (const p of picks) {
    const c = cabins.get(p.cabinId);
    if (!c) return { ok: false, code: "NOT_FOUND", reason: "CABIN_NOT_IN_MAP" };
    if (p.mode === "BERTH") {
      const mains = new Set(c.berths.filter((b) => b.bedKind !== "EXTRA").map((b) => b.unitId));
      const units = p.unitIds ?? [];
      if (!units.length || units.some((u) => !mains.has(u))) return { ok: false, code: "NOT_FOUND", reason: "CABIN_NOT_IN_MAP" };
      const pax = p.pax.filter((x) => x.qty > 0);
      if (!pax.length) return { ok: false, code: "VALIDATION", reason: "BERTH_PAX_MISMATCH" };
      berthLines.push({
        productKind: "TRIP",
        unitId,
        productId: map.header.productId,
        slotId: map.header.departureId,
        ...(map.header.optionId ? { optionId: map.header.optionId } : {}),
        pax,
        wholeCabinIds: [],
        unitIds: units,
        ...(withShare && p.berthSex?.length ? { berthSex: p.berthSex } : {}),
        ...(withShare && p.confirmShare ? { confirmShare: true as const } : {}),
      });
      berthCodes.push([c.code]);
      continue;
    }
    const g = groups.get(c.cabinTypeId) ?? { cabins: [], codes: [], pax: new Map<string, number>(), extra: [] };
    g.cabins.push(c.cabinId);
    g.codes.push(c.code);
    for (const x of p.pax) g.pax.set(x.paxTypeId, (g.pax.get(x.paxTypeId) ?? 0) + x.qty);
    g.extra.push(...p.extraUnitIds);
    if (p.extraUnitIds.length && p.extraPaxTypeId && !g.extraPax) g.extraPax = p.extraPaxTypeId;
    groups.set(c.cabinTypeId, g);
  }
  const lines: Line[] = [];
  const codes: string[][] = [];
  for (const g of groups.values()) {
    const pax = [...g.pax.entries()].filter(([, n]) => n > 0).map(([paxTypeId, qty]) => ({ paxTypeId, qty }));
    if (!pax.length) return { ok: false, code: "VALIDATION", reason: "BERTH_PAX_MISMATCH" };
    lines.push({
      productKind: "TRIP",
      unitId,
      productId: map.header.productId,
      slotId: map.header.departureId,
      ...(map.header.optionId ? { optionId: map.header.optionId } : {}),
      pax,
      wholeCabinIds: g.cabins,
      ...(g.extra.length ? { unitIds: g.extra } : {}),
      ...(g.extra.length && g.extraPax ? { extraBerthPaxTypeId: g.extraPax } : {}),
    });
    codes.push(g.codes);
  }
  // บรรทัดแยกเตียงไม่มี wholeCabinIds (รูปบรรทัด BERTH §4.3)
  for (const l of berthLines) delete (l as Partial<Line>).wholeCabinIds;
  return { ok: true, lines: [...lines, ...berthLines], cabinCodes: [...codes, ...berthCodes] };
}
async function mapFor(unitSlug: string, departureId: string, s: Awaited<ReturnType<typeof session>>): Promise<{ ok: true; map: BerthMapC } | Fail> {
  const raw = await rawMap(unitSlug, departureId);
  if (!raw.ok) return raw;
  return { ok: true, map: shape(raw.vm, s.tz, await optionOf(s, departureId), null, new Date()) };
}
function quoteC(q: Rec, codes: string[][]): QuoteResult {
  const pay = isRec(q.totals) ? q.totals.payable : null;
  const lines = (Array.isArray(q.lines) ? q.lines : []).filter(isRec).map((l, i) => {
    const items = (Array.isArray(l.items) ? l.items : []).filter(isRec).map((it) => ({ label: String(it.label ?? ""), qty: Number(it.qty ?? 0), amountMinor: minorOf(it.amount) }));
    return { cabinCodes: codes[i] ?? [], amountMinor: items.reduce((n, it) => n + it.amountMinor, 0), items, fingerprint: typeof l.fingerprint === "string" ? l.fingerprint : "" };
  });
  const split = splitOf(q.splitImpacts);
  return { ok: true, quoteId: String(q.quoteId), expiresAt: String(q.expiresAt), currency: isRec(pay) ? String(pay.currency ?? "THB") : "THB", payableMinor: minorOf(pay), lines, split, needsAck: !!split && (split.repeatedFees.length > 0 || split.groupRulesLost.length > 0 || split.promoSingleBooking) };
}

/** ราคาของห้องที่เลือก (B2) — { departureId, picks } · ต้องมีสิทธิ์ถือ (trips.seat.sell) และสร้างการจอง (trips.booking.create) */
export async function quoteCabinsAction(unitSlug: string, input: unknown): Promise<QuoteResult> {
  const departureId = idOf(isRec(input) ? input.departureId : undefined);
  const picks = picksOf(isRec(input) ? input.picks : undefined);
  const s = await session(unitSlug);
  if (!s.has("trips.seat.sell") || !s.has("trips.booking.create")) return FORBIDDEN;
  if (!departureId || !picks) return INVALID;
  const m = await mapFor(unitSlug, departureId, s);
  if (!m.ok) return m;
  const b = linesOf(m.map, s.unit.id, picks, false);
  if (!b.ok) return b;
  const r = (await quoteTrips(s.sell, { lines: b.lines })) as Rec;
  if (r.ok !== true || !isRec(r.value)) return failOf(r);
  return quoteC(r.value, b.cabinCodes);
}

/** ถือห้อง (B2) — { departureId, picks, quoteId, quoteExpiresAt, purpose: PAYMENT|SHOP_CONFIRM, acceptSplit?, idempotencyKey } */
export async function holdCabinsAction(unitSlug: string, input: unknown): Promise<HoldResult> {
  const x = isRec(input) ? input : {};
  const departureId = idOf(x.departureId);
  const picks = picksOf(x.picks);
  const s = await session(unitSlug);
  if (!s.has("trips.seat.sell") || !s.has("trips.booking.create")) return FORBIDDEN;
  if (!departureId || !picks || typeof x.quoteId !== "string" || typeof x.quoteExpiresAt !== "string" || typeof x.idempotencyKey !== "string" || !KEY_RE.test(x.idempotencyKey)) return INVALID;
  if (x.purpose !== "PAYMENT" && x.purpose !== "SHOP_CONFIRM") return INVALID;
  const m = await mapFor(unitSlug, departureId, s);
  if (!m.ok) return m;
  const b = linesOf(m.map, s.unit.id, picks, true);
  if (!b.ok) return b;
  const r = (await holdTripsAction(unitSlug, {
    quote: { lines: b.lines },
    quoteId: x.quoteId,
    quoteExpiresAt: x.quoteExpiresAt,
    idempotencyKey: x.idempotencyKey,
    ...(x.purpose === "SHOP_CONFIRM" ? { holdPurpose: "SHOP_CONFIRM" } : {}),
    ...(x.acceptSplit === true ? { acceptSplit: true } : {}),
  })) as Rec;
  if (r.ok !== true || !isRec(r.value)) return failOf(r);
  const v = r.value;
  return { ok: true, holdIds: Array.isArray(v.holdIds) ? v.holdIds.map(String) : [], basketId: typeof v.basketId === "string" ? v.basketId : null, expires: localAt(String(v.expiresAt), s.tz) };
}

function bookerOf(v: unknown): { name: string; phone?: string } | null {
  if (!isRec(v) || typeof v.name !== "string") return null;
  const name = v.name.trim().slice(0, 200);
  if (!name) return null;
  const phone = typeof v.phone === "string" ? v.phone.trim().slice(0, 40) : "";
  return { name, ...(phone ? { phone } : {}) };
}
function refsOf(v: unknown): { bookingId: string; code: string; status: string }[] {
  return (Array.isArray(v) ? v : []).filter(isRec).map((b) => ({ bookingId: String(b.bookingId ?? ""), code: String(b.code ?? ""), status: String(b.status ?? "") }));
}

/** จองและรับเงินเลย (B2 · จอใหญ่) — { departureId, picks, quoteId, quoteExpiresAt, booker, acceptSplit?, idempotencyKey } */
export async function bookCabinsNowAction(unitSlug: string, input: unknown): Promise<BookResult> {
  const x = isRec(input) ? input : {};
  const departureId = idOf(x.departureId);
  const picks = picksOf(x.picks);
  const booker = bookerOf(x.booker);
  const s = await session(unitSlug);
  if (!s.has("trips.seat.sell") || !s.has("trips.booking.create")) return FORBIDDEN;
  if (!departureId || !picks || !booker || typeof x.quoteId !== "string" || typeof x.quoteExpiresAt !== "string" || typeof x.idempotencyKey !== "string" || !KEY_RE.test(x.idempotencyKey)) return INVALID;
  const m = await mapFor(unitSlug, departureId, s);
  if (!m.ok) return m;
  const b = linesOf(m.map, s.unit.id, picks, true);
  if (!b.ok) return b;
  const r = (await bookTripsNowAction(unitSlug, {
    quote: { lines: b.lines },
    quoteId: x.quoteId,
    quoteExpiresAt: x.quoteExpiresAt,
    idempotencyKey: x.idempotencyKey,
    booker,
    pay: { method: "PAY_NOW" },
    ...(x.acceptSplit === true ? { acceptSplit: true } : {}),
  })) as Rec;
  if (r.ok !== true) return failOf(r);
  return { ok: true, bookings: refsOf(r.value) };
}

// ═══════════════ B3: ต่ออายุ · ปล่อย · ยืนยัน ═══════════════
/** hold ต้องอยู่บนผังของรอบนี้ (กันการใช้จอนี้กับ hold ของรอบอื่น) */
async function holdOnMap(unitSlug: string, departureId: string, holdId: string, s: Awaited<ReturnType<typeof session>>): Promise<{ ok: true; map: BerthMapC; hold: HoldC } | Fail> {
  const m = await mapFor(unitSlug, departureId, s);
  if (!m.ok) return m;
  const hold = m.map.holds[holdId];
  return hold ? { ok: true, map: m.map, hold } : { ok: false, code: "HOLD_NOT_FOUND" };
}

/** ต่ออายุ hold (B3) — { departureId, holdId } · trips.seat.sell */
export async function extendBerthHoldAction(unitSlug: string, input: unknown): Promise<ExtendResult> {
  const x = isRec(input) ? input : {};
  const s = await session(unitSlug);
  if (!s.has("trips.seat.sell")) return FORBIDDEN;
  const departureId = idOf(x.departureId), holdId = idOf(x.holdId);
  if (!departureId || !holdId) return INVALID;
  const h = await holdOnMap(unitSlug, departureId, holdId, s);
  if (!h.ok) return h;
  const r = (await extendHoldAction(unitSlug, { holdId })) as Rec;
  if (r.ok !== true || !isRec(r.value)) return failOf(r);
  return { ok: true, holdId, expires: localAt(String(r.value.expiresAt), s.tz) };
}

/** ปล่อย hold (B3) — { departureId, holdId } · trips.seat.sell */
export async function releaseBerthHoldAction(unitSlug: string, input: unknown): Promise<ReleaseResult> {
  const x = isRec(input) ? input : {};
  const s = await session(unitSlug);
  if (!s.has("trips.seat.sell")) return FORBIDDEN;
  const departureId = idOf(x.departureId), holdId = idOf(x.holdId);
  if (!departureId || !holdId) return INVALID;
  const h = await holdOnMap(unitSlug, departureId, holdId, s);
  if (!h.ok) return h;
  const r = (await releaseHoldAction(unitSlug, { holdId, reason: "ปล่อยจากผังเตียงหน้าร้าน" })) as Rec;
  return r.ok === true ? { ok: true } : failOf(r);
}

/** บรรทัดของ hold ในตะกร้าเดียวกัน (ยืนยันพร้อมกันทั้งตะกร้า) — เคบินจากเตียงของ hold · คนจาก audit ตอนถือ · ประเภทคนเตียงเสริมจากผู้ใช้ (ไม่มีในตัวอ่าน) */
function confirmLinesOf(map: BerthMapC, unitId: string, holdId: string, extraPax: Record<string, string>): { ok: true; holdIds: string[]; basketId: string; lines: Line[]; codes: string[]; previous: number | null; needsExtraPax: string[] } | Fail {
  const first = map.holds[holdId];
  if (!first || !first.basketId || first.hasBooking) return { ok: false, code: "VALIDATION", reason: "HOLD_MISMATCH" };
  const all = Object.values(map.holds).filter((h) => h.basketId === first.basketId && !h.hasBooking).sort((a, b) => (a.holdId < b.holdId ? -1 : 1));
  const cabins = map.decks.flatMap((d) => d.cabins);
  const lines: Line[] = [];
  const codes: string[] = [];
  const needsExtraPax: string[] = [];
  let previous: number | null = 0;
  for (const h of all) {
    if (!h.quoted || !h.quoted.pax.length) return { ok: false, code: "VALIDATION", reason: "HOLD_MISMATCH" };
    const held = new Set(h.unitIds);
    const mine = cabins.filter((c) => c.berths.some((b) => held.has(b.unitId)));
    const whole = mine.filter((c) => c.berths.filter((b) => b.bedKind !== "EXTRA" && b.status !== "BLOCKED").every((b) => held.has(b.unitId)));
    const extras = mine.flatMap((c) => c.berths.filter((b) => b.bedKind === "EXTRA" && held.has(b.unitId)).map((b) => b.unitId));
    const mains = mine.flatMap((c) => c.berths.filter((b) => b.bedKind !== "EXTRA" && held.has(b.unitId)).map((b) => b.unitId));
    const isWhole = whole.length === mine.length && mine.length > 0;
    if (extras.length && !extraPax[h.holdId]) needsExtraPax.push(h.holdId);
    lines.push({
      productKind: "TRIP",
      unitId,
      productId: map.header.productId,
      slotId: map.header.departureId,
      ...(map.header.optionId ? { optionId: map.header.optionId } : {}),
      pax: h.quoted.pax,
      wholeCabinIds: isWhole ? mine.map((c) => c.cabinId) : [],
      ...(isWhole ? (extras.length ? { unitIds: extras } : {}) : { unitIds: mains }),
      ...(extras.length && extraPax[h.holdId] ? { extraBerthPaxTypeId: extraPax[h.holdId] } : {}),
    });
    codes.push(...mine.map((c) => c.code));
    previous = previous === null ? null : previous + h.quoted.payableMinor;
  }
  // บรรทัดแยกเตียง (ไม่เหมา) ไม่มี wholeCabinIds — ตัดช่องว่างออก (รูปเดียวกับตอนถือ)
  for (const l of lines) if (!l.wholeCabinIds.length) delete (l as Partial<Line>).wholeCabinIds;
  return { ok: true, holdIds: all.map((h) => h.holdId), basketId: first.basketId, lines, codes, previous, needsExtraPax };
}
/**
 * ตะกร้าของ hold มีที่ถือของรอบอื่นที่ยัง ACTIVE กี่รายการ (คำสั่งอ่านเดียว · ร้านจาก session) — บริการยืนยันเฉพาะ hold ที่ส่ง แล้วปิดตะกร้า
 * ⇒ ที่ถือของรอบอื่นในตะกร้าเดียวกันจะยืนยันไม่ได้อีก · จอนี้เห็นแค่ผังของรอบนี้ จึงปฏิเสธการยืนยันเมื่อมี (ไม่แตะรอบอื่นโดยผู้ใช้ไม่รู้ · ไม่มีตัวอ่านของบริการ)
 */
async function otherDepartureHolds(s: Awaited<ReturnType<typeof session>>, basketId: string, departureId: string): Promise<number> {
  const rows = await tenantDb({ tenantId: s.auth.active.tenantId, unitId: s.unit.id }).$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS "n" FROM "TripHold"
    WHERE "tenantId" = ${s.auth.active.tenantId} AND "unitId" = ${s.unit.id} AND "basketId" = ${basketId} AND "status" = 'ACTIVE' AND "departureId" <> ${departureId}`;
  return Number(rows[0]?.n ?? 0);
}
function extraPaxOf(v: unknown): Record<string, string> | null {
  if (v === undefined || v === null) return {};
  if (!isRec(v)) return null;
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v)) {
    if (!idOf(k) || !idOf(val)) return null;
    out[k] = String(val);
  }
  return out;
}

/** เตรียมยืนยัน (B3 "ไปยืนยัน") — ราคาปัจจุบันของทุก hold ในตะกร้า เทียบยอดตอนถือ · { departureId, holdId, extraPax? } · trips.booking.create */
export async function prepareConfirmAction(unitSlug: string, input: unknown): Promise<PrepareResult> {
  const x = isRec(input) ? input : {};
  const s = await session(unitSlug);
  if (!s.has("trips.booking.create")) return FORBIDDEN;
  const departureId = idOf(x.departureId), holdId = idOf(x.holdId), extraPax = extraPaxOf(x.extraPax);
  if (!departureId || !holdId || !extraPax) return INVALID;
  const h = await holdOnMap(unitSlug, departureId, holdId, s);
  if (!h.ok) return h;
  const c = confirmLinesOf(h.map, s.unit.id, holdId, extraPax);
  if (!c.ok) return c;
  const others = await otherDepartureHolds(s, c.basketId, departureId);
  if (others > 0) return { ok: true, quoteId: "", currency: "THB", payableMinor: 0, previousMinor: c.previous, holdIds: c.holdIds, cabinCodes: c.codes, needsAck: false, split: null, needsExtraPax: [], otherHolds: others };
  if (c.needsExtraPax.length) return { ok: true, quoteId: "", currency: "THB", payableMinor: 0, previousMinor: c.previous, holdIds: c.holdIds, cabinCodes: c.codes, needsAck: false, split: null, needsExtraPax: c.needsExtraPax, otherHolds: 0 };
  const r = (await quoteTrips(s.sell, { lines: c.lines })) as Rec;
  if (r.ok !== true || !isRec(r.value)) return failOf(r);
  const q = quoteC(r.value, []);
  if (!q.ok) return q;
  return { ok: true, quoteId: q.quoteId, currency: q.currency, payableMinor: q.payableMinor, previousMinor: c.previous, holdIds: c.holdIds, cabinCodes: c.codes, needsAck: q.needsAck, split: q.split, needsExtraPax: [], otherHolds: 0 };
}

/** ยืนยันการจองจาก hold (B3) — { departureId, holdId, quoteId, booker, pay: PAY_NOW|PAY_LATER, extraPax?, acceptSplit?, idempotencyKey } · trips.booking.create */
export async function confirmBerthHoldsAction(unitSlug: string, input: unknown): Promise<BookResult> {
  const x = isRec(input) ? input : {};
  const s = await session(unitSlug);
  if (!s.has("trips.booking.create")) return FORBIDDEN;
  const departureId = idOf(x.departureId), holdId = idOf(x.holdId), extraPax = extraPaxOf(x.extraPax), booker = bookerOf(x.booker);
  if (!departureId || !holdId || !extraPax || !booker || typeof x.quoteId !== "string" || typeof x.idempotencyKey !== "string" || !KEY_RE.test(x.idempotencyKey)) return INVALID;
  if (x.pay !== "PAY_NOW" && x.pay !== "PAY_LATER") return INVALID;
  const h = await holdOnMap(unitSlug, departureId, holdId, s);
  if (!h.ok) return h;
  const c = confirmLinesOf(h.map, s.unit.id, holdId, extraPax);
  if (!c.ok) return c;
  // ห้ามเดาประเภทคนของเตียงเสริม (มติผู้คุม) · ห้ามปิดตะกร้าที่มีที่ถือของรอบอื่น
  if (c.needsExtraPax.length) return { ok: false, code: "VALIDATION", reason: "EXTRA_PAX_REQUIRED" };
  if ((await otherDepartureHolds(s, c.basketId, departureId)) > 0) return { ok: false, code: "VALIDATION", reason: "BASKET_OTHER_DEPARTURES" };
  const r = (await confirmTripsAction(unitSlug, {
    basketId: c.basketId,
    holdIds: c.holdIds,
    quote: { lines: c.lines },
    quoteId: x.quoteId,
    idempotencyKey: x.idempotencyKey,
    booker,
    pay: { method: x.pay },
    ...(x.acceptSplit === true ? { acceptSplit: true } : {}),
  })) as Rec;
  if (r.ok !== true) return failOf(r);
  return { ok: true, bookings: refsOf(r.value) };
}
