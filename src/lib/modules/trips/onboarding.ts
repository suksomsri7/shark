// ─────────────────────────────────────────────────────────────
// trips/onboarding.ts — บริการ "ตัวช่วยเปิดร้าน 4 ขั้น" (RUN TRIPS T1.9a · ใบสั่ง ledger/trips-briefs/T1.9.md §1 §3 §4 §6)
//   ตัวเรียงลำดับ + ด่านสิทธิ์รวม: ทุกการเขียนผ่านบริการเดิม (applyTemplate · createProduct · createOption · setOptionActive · setPrice ·
//   createSchedule · materializeSchedule · publishProduct · saveTripsSettings · savePaymentProfile) — ไม่มีทางลัดเขียนตาราง
// 🔴 ด่านรวมเป็นด่านเดียวของ setPrice และ savePaymentProfile (บริการเดิมไม่มีด่านสิทธิ์) · สิทธิ์ตัดสินจากสมาชิกภาพสด (tripsUnitGate)
// 🔴 ทุกตัวคืนผล ไม่ throw · เวลา = opts.now · tz = businessUnit.settings.timezone · ไม่อ่าน credentials · ไม่มีเลขพร้อมเพย์เต็มใน log/ผลผิดพลาด
// 🔴 กันซ้ำ (D-9 ยืนยันจากโค้ดแล้ว): token→slug + "มีแล้วข้าม" ทุกชิ้น · createOption คิด sortOrder ใต้ lockProduct FOR UPDATE (products.ts:958)
//   · TripDeparture UNIQUE (productId, optionId, startsAt) NULLS NOT DISTINCT (migration 20270201000100_trips:1057) + insertDepartureTx จับ 23505 ใต้ savepoint
// ─────────────────────────────────────────────────────────────
import { tenantDb } from "@/lib/core/db";
import { applyTemplate, getDef, getTemplate, resolveSettings, type Resolved } from "@/lib/core/settings";
import type { SellCtx } from "@/lib/core/sellable";
import { isValidPromptPayId } from "@/lib/payment/promptpay";
import { receiverFor } from "@/lib/payment/receiver";
import { canManagePaymentProfile, getPaymentProfile, maskPromptPayId, savePaymentProfile } from "@/lib/payment/service";
import { TRIPS_PRICE_EXAMPLE_DEFAULT, bookProductUrl, bookShopUrl, sectionOfGroup } from "@/components/trips/trips-shared";
import { vatRegisteredOf } from "./costs";
import { MATERIALIZE_ACTION_MAX_CHUNKS, createSchedule, materializeSchedule, pauseSchedule } from "./departures";
import { addDaysYmd, normalizeTimezone, stopSellBlocks, utcToLocal } from "./departures-core";
import { expandSchedule } from "./departures-core"; // มติรอบ 14 Y1
import { SETUP_DEFAULT_ROWS, SETUP_MSG, cutoffTextOf, differsOf, hhmmToMin, minToHhmm, productMissingOf, tokenSuffixOf, templateChangesOf } from "./onboarding-core";
import { setupCurrentOf, setupFirstProductOf, setupSlugOf, setupStepsOf, setupTodoOf } from "./onboarding-core";
import { applySetupTypeInput, createSetupProductInput, openSetupBookingInput, previewSetupBookingInput, saveSetupPromptpayInput, setupVMInput } from "./onboarding-core";
import type { SetupErrorCode, SetupFacts, SetupLineVM, SetupProductFacts, SetupVM } from "./onboarding-core";
import { cutoffRawOf } from "./onboarding-core"; // มติรอบ 5 R1 (T1.9b)
import { setupLabelMapOf } from "./onboarding-labels"; // มติรอบ 8 V11
import { TRIPS_MSG_KINDS_A } from "./notify-core";
import { tripsUnitGate, type TripsUnitGate } from "./pickup";
import { setPrice } from "./prices";
import { quoteTripLine } from "./pricing";
import { createOption, createProduct, publishProduct, setOptionActive } from "./products";
import { updateProduct } from "./products"; // มติรอบ 9 W2
import { settingsActorOf } from "./screens";
import { saveTripsSettings } from "./trips-settings";

type Ctx = { tenantId: string; actorUserId: string };
type Opts = { now?: Date };
type Fail = { ok: false; code: SetupErrorCode; message: string; details?: Record<string, unknown> };
type PartStage = "PRODUCT" | "OPTION" | "PRICE_ADULT" | "PRICE_CHILD" | "SCHEDULE" | "MATERIALIZE" | "CONTACT" | "PUBLISH" | "BOOKING_SWITCH";
const fail = (code: SetupErrorCode, details?: Record<string, unknown>): Fail => ({ ok: false, code, message: SETUP_MSG[code], ...(details ? { details } : {}) });
const isFail = (x: unknown): x is Fail => typeof x === "object" && x !== null && (x as { ok?: unknown }).ok === false;
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** cause = รหัสของบริการเดิมตรงตัว · throw ⇒ "EXCEPTION" (ไม่ส่งข้อความดิบออก — อาจมีข้อมูลในฐาน) */
const causeOf = (r: unknown): string => (isRec(r) && typeof r.code === "string" ? r.code : "EXCEPTION");
const partFailed = (stage: PartStage, productId: string | null, cause: string): Fail => fail("PART_FAILED", { stage, ...(productId ? { productId } : {}), cause });
const nowOf = (opts?: Opts): Date => (opts?.now instanceof Date ? opts.now : new Date());
const SETTINGS_ANY = ["trips.settings.edit", "trips.settings.money"] as const;
const PRODUCT_VIEW_ANY = ["trips.product.view", "trips.product.edit", "trips.product.publish"] as const;
const SELLABLE_STATUSES = ["OPEN", "GUARANTEED"];
/** มติรอบ 8 V5: ค่าเติมเพื่อตรวจรูป เมื่อทำต่อโดยไม่ส่งช่องรอบ (ไม่ถูกเขียน — ทางสร้างตัวเลือก/กฎรอบปฏิเสธเมื่อ noSched) */
const SCHED_FILL = { capacity: 1, startHhmm: "08:00", endHhmm: "09:00", rule: { kind: "DAILY" }, dateFrom: "2000-01-01" } as const;
/** E4: แถวราคาฐาน — ไม่ระบุตัวเลือก/ฤดู/รอบ/เคบิน/วันในสัปดาห์/ช่วงจอง/ช่วงเดินทาง · บาท */
const BASE_PRICE_WHERE = { optionId: null, seasonId: null, departureId: null, cabinTypeId: null, weekdayMask: null, bookFrom: null, travelFrom: null, currency: "THB" } as const;

/** สมาชิกภาพสด → หน่วยของร้าน → TRIPS (ด่านเดียวกับจอ TRIPS) */
async function gateOf(ctx: unknown, input: unknown): Promise<TripsUnitGate | Fail> {
  const g = await tripsUnitGate(ctx, isRec(input) ? { unitId: input.unitId } : {});
  return "db" in g ? g : fail(g.code);
}
const missingOf = (g: TripsUnitGate, actions: readonly string[]) => actions.filter((a) => !g.can(a));
const tripCtx = (g: TripsUnitGate): Ctx => ({ tenantId: g.tenantId, actorUserId: g.actorUserId });
const sellCtx = (g: TripsUnitGate, channel: SellCtx["channel"], now: Date): SellCtx => ({ tenantId: g.tenantId, unitId: g.unitId, channel, actor: { kind: "STAFF", userId: g.actorUserId }, now, locale: "th" });
async function tzOf(g: TripsUnitGate): Promise<string> {
  const u = await tenantDb({ tenantId: g.tenantId }).businessUnit.findFirst({ where: { id: g.unitId }, select: { settings: true } });
  return normalizeTimezone(isRec(u?.settings) ? u.settings.timezone : null);
}
/** origin ของแอป — ลอกตรรกะ notify.ts:111 appOrigin (m-3 · ไม่แก้ notify.ts) */
function appOrigin(): string {
  for (const raw of [process.env.APP_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    try {
      const u = new URL(raw.trim());
      if (u.protocol === "https:" || u.protocol === "http:") return u.origin;
    } catch {
      /* ค่าเพี้ยน — ลองตัวถัดไป */
    }
  }
  return "";
}
const valueOf = (s: Record<string, Resolved>, key: string): unknown => s[key]?.value;
const minPaxOf = (v: unknown): number | null => (isRec(v) && typeof v.minPax === "number" ? v.minPax : null);
const i18nTh = (v: unknown): string => (isRec(v) && typeof v.th === "string" ? v.th : "");

// ═══════════════ ข้อเท็จจริงของสินค้าในหน่วย (อ่านอย่างเดียว · 1 + 5 คำสั่ง) ═══════════════
async function readProductFacts(g: TripsUnitGate, now: Date, productId?: string) {
  const rows = await g.db.tripProduct.findMany({
    where: productId ? { id: productId } : {},
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, slug: true, title: true, status: true, productType: true, body: true, createdAt: true },
  });
  const ids = rows.map((r) => r.id);
  if (!ids.length) return { rows, facts: [] as SetupProductFacts[], tourScheduleIds: new Set<string>() };
  const inIds = { productId: { in: ids } };
  const [opts, pax, prices, scheds, deps] = await Promise.all([
    g.db.tripOption.groupBy({ by: ["productId"], where: { ...inIds, active: true }, _count: { _all: true } }),
    g.db.tripPaxType.findMany({ where: inIds, select: { id: true, productId: true, code: true, active: true } }),
    g.db.tripPrice.findMany({ where: { ...inIds, ...BASE_PRICE_WHERE }, distinct: ["productId", "paxTypeId"], select: { productId: true, paxTypeId: true } }),
    g.db.tripSchedule.groupBy({ by: ["productId"], where: inIds, _count: { _all: true } }),
    g.db.tripDeparture.groupBy({ by: ["productId"], where: { ...inIds, startsAt: { gt: now }, status: { not: "CANCELLED" } }, _count: { _all: true } }),
  ]);
  const has = (list: { productId: string }[]) => new Set(list.map((x) => x.productId));
  const [hasOpt, hasSched, hasDep] = [has(opts), has(scheds), has(deps)];
  const codeOf = new Map(pax.map((p) => [p.id, p.code]));
  const facts = rows.map((r): SetupProductFacts => {
    const pr = prices.filter((x) => x.productId === r.id);
    const infants = pax.filter((p) => p.productId === r.id && p.code === "INFANT" && p.active);
    const body = isRec(r.body) ? r.body : {};
    return {
      id: r.id, slug: r.slug, titleTh: i18nTh(r.title), status: r.status, createdAtMs: r.createdAt.getTime(),
      hasOption: hasOpt.has(r.id), hasSchedule: hasSched.has(r.id), hasFutureDeparture: hasDep.has(r.id),
      hasAdultPrice: pr.some((x) => x.paxTypeId === null || codeOf.get(x.paxTypeId) === "ADULT"),
      hasContent: (Array.isArray(body.photoFileIds) && body.photoFileIds.length > 0) || !!i18nTh(body.summary).trim(),
      infantOk: infants.every((i) => pr.some((x) => x.paxTypeId === i.id)),
    };
  });
  const tourScheduleIds = new Set(rows.filter((r) => r.productType === "TOUR" && hasSched.has(r.id)).map((r) => r.id));
  return { rows, facts, tourScheduleIds };
}

// ═══════════════ LINE (B-1: อ่านผ่าน tenantDb · ระบบแชท ≤ 3 · ไม่อ่าน credentials) ═══════════════
async function lineOf(tenantId: string, lineConnectionId: unknown): Promise<SetupLineVM> {
  const systems = await tenantDb({ tenantId }).appSystem.findMany({ where: { type: "CHAT", active: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true }, take: 3 });
  const select = { id: true, displayName: true, status: true, type: true, systemId: true } as const; // ห้าม credentials
  const perSystem = await Promise.all(systems.map((s) => tenantDb({ tenantId, systemId: s.id }).chatChannelConnection.findMany({ where: { type: "LINE" }, select })));
  const conns = perSystem.flat();
  const usable = conns.filter((c) => c.type === "LINE" && c.status !== "DISABLED");
  const unit = usable.find((c) => c.id === lineConnectionId);
  if (unit) return { state: "UNIT_OA", name: unit.displayName, chatSystemId: unit.systemId };
  if (usable[0]) return { state: "TENANT_HAS_OA", chatSystemId: usable[0].systemId };
  return systems[0] ? { state: "NONE", chatSystemId: systems[0].id } : { state: "NONE" };
}
const lineHrefOf = (l: SetupLineVM) => (l.chatSystemId ? `/app/sys/${l.chatSystemId}` : "/app/settings/systems");

// ═══════════════ loadSetupGate · loadSetupVM ═══════════════
async function loadSetupGateRun(ctx: Ctx, input: unknown): Promise<{ ok: true; canSetup: boolean } | Fail> {
  const g = await gateOf(ctx, input);
  if (isFail(g)) return g;
  return { ok: true, canSetup: g.canAny([...SETTINGS_ANY, "trips.product.edit"]) };
}

/** คีย์ค่าตั้งทั้งหมดที่ตัวช่วยอ่าน — resolveSettings ครั้งเดียว (M-5) */
const VM_KEYS = [
  ...SETUP_DEFAULT_ROWS,
  "trips.public.bookingEnabled", "trips.public.shopContact", "trips.sell.confirmMode", "trips.tax.priceIncludesVat", "trips.tax.vatRegistered", "trips.pax.childPricePct",
  "trips.sell.departureHorizonDays", "trips.license.oneTimeNotice", "messaging.lineConnectionId", "payments.receiver",
];
async function loadSetupVMRun(ctx: Ctx, input: unknown, opts?: Opts): Promise<{ ok: true; vm: SetupVM } | Fail> {
  const g = await gateOf(ctx, input);
  if (isFail(g)) return g;
  if (!g.canAny([...SETTINGS_ANY, "trips.product.edit"])) return fail("FORBIDDEN", { missing: [...SETTINGS_ANY, "trips.product.edit"] });
  const p = setupVMInput.safeParse(input);
  if (!p.success) return fail("INVALID_INPUT");
  const now = nowOf(opts);
  const tdb = tenantDb({ tenantId: g.tenantId });
  const [tz, shop, s, profile, pf, rc, pp, members] = await Promise.all([
    tzOf(g),
    tdb.tenant.findFirst({ where: { id: g.tenantId }, select: { slug: true, name: true } }),
    resolveSettings({ tenantId: g.tenantId }, VM_KEYS, { unitId: g.unitId }, now),
    g.db.settingProfile.findFirst({ where: { domain: "trips" }, select: { templateKey: true } }),
    readProductFacts(g, now),
    receiverFor({ tenantId: g.tenantId }, g.unitId),
    getPaymentProfile({ tenantId: g.tenantId }),
    tdb.membership.count({ where: { tenantId: g.tenantId, acceptedAt: { not: null } } }),
  ]);
  const line = await lineOf(g.tenantId, valueOf(s, "messaging.lineConnectionId"));
  const isOwner = g.member.role === "OWNER";
  const templateKey = profile?.templateKey ?? null;
  const contact = valueOf(s, "trips.public.shopContact");
  const contactAny = isRec(contact) && ["phone", "line", "address"].some((k) => typeof contact[k] === "string" && (contact[k] as string).trim() !== "");
  const msg = valueOf(s, "trips.msg.enabled");
  const unitPath = `/app/u/${g.unitSlug}`;
  const facts: SetupFacts = {
    hasProfile: !!profile,
    products: pf.facts,
    hasReceiver: rc !== null,
    bookingEnabled: valueOf(s, "trips.public.bookingEnabled") === true,
    line: line.state,
    lineHref: lineHrefOf(line),
    acceptedMembers: members,
    contactAny,
    msgAnyEnabled: isRec(msg) && TRIPS_MSG_KINDS_A.some((k) => msg[k] === true),
    unitPath,
  };
  const steps = setupStepsOf(facts);
  const first = setupFirstProductOf(facts);
  const origin = appOrigin();
  const shopSlug = shop?.slug ?? "";
  const rcSetting = valueOf(s, "payments.receiver");
  const viaSetting = isRec(rcSetting) && (typeof rcSetting.promptpayId === "string" || typeof rcSetting.paymentProfileId === "string");
  const receiver = rc
    ? { masked: maskPromptPayId(rc.promptpayId) ?? "", displayName: rc.displayName, source: viaSetting ? ("UNIT_SETTING" as const) : ("PROFILE" as const) }
    : pp?.promptpayId
      ? { masked: maskPromptPayId(pp.promptpayId) ?? "", displayName: pp.displayName ?? shop?.name ?? "", source: "PROFILE" as const }
      : null;
  const defaults = g.canAny(SETTINGS_ANY)
    ? SETUP_DEFAULT_ROWS.map((key) => {
        const def = getDef(key);
        const value = valueOf(s, key);
        const templateValue = def?.defaults[templateKey ?? "_fallback"];
        const masked = !isOwner && (def?.ownerOnly === true || def?.sensitivity === "PRIVACY");
        return { key, section: sectionOfGroup(def?.group ?? ""), value: masked ? null : value, templateValue: masked ? null : templateValue, differs: masked ? false : differsOf(value, templateValue), masked };
      })
    : null;
  const vatReg = vatRegisteredOf(s);
  const vm: SetupVM = {
    unit: { id: g.unitId, slug: g.unitSlug, name: g.unitName, tz },
    shop: { slug: shopSlug, name: shop?.name ?? "" },
    actor: {
      isOwner,
      can: {
        applyType: isOwner, product: g.can("trips.product.edit"), price: g.can("trips.price.edit"), departure: g.can("trips.departure.edit"),
        publish: g.can("trips.product.publish"), settings: g.can("trips.settings.edit"), payment: canManagePaymentProfile(g.member),
      },
    },
    steps,
    current: p.data.step ?? setupCurrentOf(steps),
    template: templateKey ? { key: templateKey, labelTh: getTemplate("trips", templateKey)?.labelTh ?? templateKey } : null,
    firstProduct: first ? { id: first.id, slug: first.slug, titleTh: first.titleTh, status: first.status, missing: productMissingOf(first) } : null,
    productCount: pf.facts.filter((x) => x.status !== "ARCHIVED").length,
    hasTourSchedule: pf.tourScheduleIds.size > 0,
    otherActiveProducts: pf.facts.filter((x) => x.status === "ACTIVE" && x.id !== first?.id).length,
    defaults,
    childPct: typeof valueOf(s, "trips.pax.childPricePct") === "number" ? (valueOf(s, "trips.pax.childPricePct") as number) : null,
    vatLabel: vatReg === false ? "NONE" : valueOf(s, "trips.tax.priceIncludesVat") === false ? "EXC" : "INC",
    horizonDays: typeof valueOf(s, "trips.sell.departureHorizonDays") === "number" ? (valueOf(s, "trips.sell.departureHorizonDays") as number) : null,
    minPax: minPaxOf(valueOf(s, "trips.sell.minToDepart")),
    receiver,
    line,
    booking: { enabled: facts.bookingEnabled, confirmMode: String(valueOf(s, "trips.sell.confirmMode") ?? "AUTO"), contactEmpty: !contactAny, bookUrl: bookShopUrl(origin, shopSlug), productUrl: first ? bookProductUrl(origin, shopSlug, first.slug) : null },
    licenseNotice: valueOf(s, "trips.license.oneTimeNotice") === true,
    todo: setupTodoOf(facts),
    today: utcToLocal(tz, now).ymd,
    labels: setupLabelMapOf(SETUP_DEFAULT_ROWS, getDef),
    msgKinds: TRIPS_MSG_KINDS_A, // W3: ชุดเดียวกับ msgAnyEnabled ของรายการทำต่อ
  };
  return { ok: true, vm };
}

// ═══════════════ ขั้น 1 · ประเภทกิจการ (applyTemplate · KEEP_CUSTOM เสมอ · trips แล้ว agency · ไม่เรียก ticket) ═══════════════
async function applySetupTypeRun(ctx: Ctx, input: unknown, _opts?: Opts): Promise<{ ok: true; templateKey: string; trips: "APPLIED" | "SKIPPED"; agency: "APPLIED" | "SKIPPED" | "FAILED" } | Fail> {
  const g = await gateOf(ctx, input);
  if (isFail(g)) return g;
  const p = applySetupTypeInput.safeParse(input);
  if (!p.success) return fail("INVALID_INPUT");
  if (g.member.role !== "OWNER") return fail("OWNER_ONLY");
  const key = p.data.businessType;
  if (key === "ATTRACTION") return fail("TYPE_NOT_AVAILABLE");
  const [profiles, products, tourSched, custom] = await Promise.all([
    g.db.settingProfile.findMany({ where: { domain: { in: ["trips", "agency"] } }, select: { domain: true, templateKey: true } }),
    g.db.tripProduct.count(),
    key === "LIVEABOARD" ? g.db.tripSchedule.findMany({ select: { productId: true }, distinct: ["productId"] }) : Promise.resolve([]),
    tenantDb({ tenantId: g.tenantId }).settingValue.findMany({ where: { scope: "UNIT", scopeId: g.unitId, OR: [{ key: { startsWith: "trips." } }, { key: { startsWith: "agency." } }] }, select: { key: true } }),
  ]);
  if (tourSched.length && (await g.db.tripProduct.count({ where: { id: { in: tourSched.map((x) => x.productId) }, productType: "TOUR" } })) > 0) return fail("TYPE_CONFLICT");
  const prof = (d: string) => profiles.find((x) => x.domain === d)?.templateKey ?? null;
  const [oldTrips, oldAgency] = [prof("trips"), prof("agency")];
  const doTrips = oldTrips !== key;
  const doAgency = oldAgency !== key;
  if (!doTrips && !doAgency) return { ok: true, templateKey: key, trips: "SKIPPED", agency: "SKIPPED" };
  // M-4 (+ E5): โปรไฟล์ trips/agency ที่ต่าง หรือหน่วยมีสินค้า ⇒ ต้องยืนยัน (ตัวช่วยไม่เปลี่ยนค่าใดโดยไม่ถาม) · changes รวมสองโดเมน
  const differs = (old: string | null) => old !== null && old !== key;
  if (p.data.confirmChange !== true && (differs(oldTrips) || differs(oldAgency) || products > 0)) {
    const customKeys = [...new Set(custom.map((c) => c.key))];
    const changes = [...templateChangesOf(oldTrips, key, customKeys), ...templateChangesOf(oldAgency, key, customKeys, "agency")];
    return fail("CONFIRM_REQUIRED", { changes, labels: setupLabelMapOf(changes.map((c) => c.key), getDef) }); // V11: ป้ายของกล่องยืนยัน P1
  }
  const apply = (domain: "trips" | "agency") =>
    applyTemplate(settingsActorOf(g), { tenantId: g.tenantId }, { unitId: g.unitId, domain, templateKey: key, overwrite: "KEEP_CUSTOM" }).catch(() => ({ ok: false as const, code: "EXCEPTION" as const }));
  if (doTrips) {
    const r = await apply("trips");
    if (!r.ok) return r.code === "PERMISSION" ? fail("OWNER_ONLY") : r.code === "NOT_FOUND" ? fail("NOT_FOUND") : fail("BUSY", { cause: r.code });
  }
  const agency = doAgency ? ((await apply("agency")).ok ? "APPLIED" : "FAILED") : "SKIPPED";
  return { ok: true, templateKey: key, trips: doTrips ? "APPLIED" : "SKIPPED", agency };
}

// ═══════════════ ขั้น 2 · สินค้าแรก — ตัวเรียงลำดับ สินค้า → ตัวเลือก → ราคา → กฎรอบ → รอบ (ทำต่อได้ทุกชิ้น) ═══════════════
const CREATE_PERMS = ["trips.product.edit", "trips.price.edit", "trips.departure.edit"] as const;
const BASE_PRICE = { optionId: null, seasonId: null, departureId: null, cabinTypeId: null } as const;
/** priceKept (E4): แถวราคาฐานที่มีอยู่แล้วจึงคงไว้ ไม่เขียนทับด้วยค่าจากฟอร์ม — จอบอก "ใช้ราคาเดิม ฿x · แก้ที่หน้าสินค้า" */
type CreateOk = { ok: true; productId: string; productSlug: string; resumed: boolean; departuresCreated: number; complete: boolean; priceKept: { code: "ADULT" | "CHILD"; amountSatang: number }[] };

async function createSetupProductRun(ctx: Ctx, input: unknown, opts?: Opts): Promise<CreateOk | Fail> {
  const g = await gateOf(ctx, input);
  if (isFail(g)) return g;
  // ด่านรวม (ไม่เขียน) — ด่านเดียวของราคา: setPrice ไม่ตรวจสิทธิ์เอง
  const missing = missingOf(g, CREATE_PERMS);
  if (missing.length) return fail("FORBIDDEN", { missing });
  // มติรอบ 8 V5: ทำต่อทริปที่มีตัวเลือก + กฎรอบแล้ว ⇒ จอไม่ส่งช่องรอบ — เติมค่าเพื่อตรวจรูปเท่านั้น · ทางที่จะใช้ค่าเหล่านี้ (สร้างตัวเลือก/กฎรอบ) ปฏิเสธ ไม่เขียนค่าแทน
  const noSched = isRec(input) && input.resumeProductId !== undefined && input.capacity === undefined && input.startHhmm === undefined && input.endHhmm === undefined && input.rule === undefined;
  const p = createSetupProductInput.safeParse(noSched ? { ...(input as Record<string, unknown>), ...SCHED_FILL } : input);
  if (!p.success) return fail("INVALID_INPUT", { field: String(p.error.issues[0]?.path[0] ?? "") }); // X4: ช่องที่ผิด (กฎที่ไม่ผูกช่อง ⇒ "")
  const v = p.data;
  const now = nowOf(opts);
  const [tz, s] = await Promise.all([
    tzOf(g),
    resolveSettings({ tenantId: g.tenantId }, ["trips.general.customerLocales", "trips.pax.childPricePct", "trips.sell.departureHorizonDays", "trips.sell.minToDepart"], { unitId: g.unitId }, now),
  ]);
  if (s["trips.sell.minToDepart"]?.templateKey === "LIVEABOARD") return fail("PRODUCT_TYPE_NOT_AVAILABLE");
  if (v.childPriceSatang === null && v.adultPriceSatang !== undefined && typeof valueOf(s, "trips.pax.childPricePct") !== "number") return fail("INVALID_INPUT", { field: "childPriceSatang" });
  const today = utcToLocal(tz, now).ymd;
  if (noSched) v.dateFrom = addDaysYmd(today, 1);
  const horizon = valueOf(s, "trips.sell.departureHorizonDays");
  if (v.dateFrom < addDaysYmd(today, 1) || (typeof horizon === "number" && v.dateFrom > addDaysYmd(today, horizon))) return fail("INVALID_INPUT", { field: "dateFrom" });
  const minPax = minPaxOf(valueOf(s, "trips.sell.minToDepart"));
  if (noSched) v.capacity = Math.max(v.capacity, minPax ?? 1);
  if (minPax !== null && v.capacity < minPax) return fail("CAPACITY_BELOW_MIN", { minPax });

  // ── 1) สินค้า: resumeProductId (ชี้ตัว) หรือ token หรือสร้างใหม่ ──
  //   E3: ทาง token แตะเฉพาะสินค้า DRAFT ทัวร์ที่ตัวช่วยออก slug ให้ = slug เท่ากับ setupSlugOf(ชื่อไทยที่บันทึก, token) ตรงตัว
  //   (ชื่อในฟอร์มที่แก้ระหว่างพังไม่ใช้ · สินค้าที่ร้านตั้ง slug เองแต่ท้ายบังเอิญตรง 6 ตัวของ token ไม่ถูกแตะ)
  const tc = tripCtx(g);
  const token = v.clientToken ?? "";
  const byToken = async (): Promise<{ id: string; slug: string } | null> => {
    const rows = await g.db.tripProduct.findMany({
      where: { status: "DRAFT", productType: "TOUR", slug: { endsWith: tokenSuffixOf(token) } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, slug: true, title: true },
      take: 20,
    });
    const mine = rows.find((r) => r.slug === setupSlugOf(i18nTh(r.title), token));
    return mine ? { id: mine.id, slug: mine.slug } : null;
  };
  // X1 (มติรอบ 13): กุญแจกันซ้ำเทียบเนื้อหา — token เดิม + สินค้าครบแล้ว ⇒ เล่นซ้ำได้เฉพาะเมื่อค่าที่ส่งตรงกับที่ token นี้สร้างทุกตัว:
  //   ราคาฐานผู้ใหญ่ (สตางค์) · ราคาฐานเด็ก (null = ไม่มีแถว CHILD) · ความจุ · เวลาเริ่ม (นาที) · ความยาวรอบ (จบ−เริ่ม) · กฎวัน (ชนิด + วันเรียง) · วันเริ่ม
  //   ชื่อไม่เทียบ (E3 · P-8: แก้ชื่อระหว่างพังแล้วส่งซ้ำ = คำขอเดิม) · ต่างแม้ตัวเดียว ⇒ NOT_RESUMABLE ไม่เขียนอะไร · สินค้ายังขาด ⇒ ทำต่อตามเดิม
  const tokenDiffers = async (id: string): Promise<boolean> => {
    const f = (await readProductFacts(g, now, id)).facts[0];
    if (f === undefined || productMissingOf(f).length > 0) return false;
    const [opt, sch, pr, pax] = await Promise.all([
      g.db.tripOption.findFirst({ where: { productId: id, active: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { durationMin: true } }),
      g.db.tripSchedule.findFirst({ where: { productId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { rule: true, departTimeMin: true, capacity: true, dateFrom: true } }),
      g.db.tripPrice.findMany({ where: { productId: id, ...BASE_PRICE_WHERE }, select: { paxTypeId: true, amountMinor: true } }),
      g.db.tripPaxType.findMany({ where: { productId: id }, select: { id: true, code: true } }),
    ]);
    const codeOf = (pid: string | null) => (pid === null ? "ADULT" : pax.find((x) => x.id === pid)?.code);
    const price = (c: string) => pr.find((x) => codeOf(x.paxTypeId) === c)?.amountMinor ?? null;
    const rule = (r: unknown) => (isRec(r) ? `${String(r.kind)}:${Array.isArray(r.weekdays) ? [...r.weekdays].map(Number).sort((a, b) => a - b).join(",") : ""}` : "");
    const had = [price("ADULT"), price("CHILD"), sch?.capacity, sch?.departTimeMin, opt?.durationMin, rule(sch?.rule), sch?.dateFrom.toISOString().slice(0, 10)];
    const sent = [v.adultPriceSatang, v.childPriceSatang, v.capacity, hhmmToMin(v.startHhmm), hhmmToMin(v.endHhmm) - hhmmToMin(v.startHhmm), rule(v.rule), v.dateFrom];
    return JSON.stringify(had) !== JSON.stringify(sent);
  };
  let product: { id: string; slug: string } | null;
  let resumed = true;
  if (v.resumeProductId !== undefined) {
    const pf = await readProductFacts(g, now, v.resumeProductId);
    const row = pf.rows[0];
    if (!row) return fail("NOT_FOUND");
    if (row.status !== "DRAFT" || row.productType !== "TOUR" || productMissingOf(pf.facts[0]).length === 0) return fail("NOT_RESUMABLE");
    // มติรอบ 6 T3: ทำต่อโดยไม่ส่งราคา ⇒ ต้องมีราคาฐานผู้ใหญ่อยู่แล้ว (ปฏิเสธก่อนเขียนอะไร · ไม่มีราคาแทน)
    if (v.adultPriceSatang === undefined && !pf.facts[0]?.hasAdultPrice) return fail("INVALID_INPUT", { field: "adultPriceSatang" });
    if (pf.facts[0]?.hasAdultPrice) v.childPriceSatang = null; // มติรอบ 9 W1: ทริปมีราคาผู้ใหญ่แล้ว ⇒ ไม่เขียนแถว CHILD (ราคาทุกชนิดแก้ในหน้าสินค้า)
    // W2: ทริปร่างไม่มีชื่อไทย ⇒ บันทึกชื่อที่กรอกตอนทำต่อ · มีชื่อไทยแล้ว ⇒ ไม่แตะ
    if (!i18nTh(row.title).trim()) {
      const u = await updateProduct(tc, { unitId: g.unitId, productId: row.id, title: { ...(isRec(row.title) ? row.title : {}), th: v.titleTh } }).catch(() => null);
      if (!u?.ok) return partFailed("PRODUCT", row.id, u ? u.code : "EXCEPTION");
    }
    product = { id: row.id, slug: row.slug };
  } else {
    product = await byToken();
    if (product && (await tokenDiffers(product.id))) return fail("NOT_RESUMABLE");
    if (!product) {
      // มติรอบ 14 Y1: ตรวจก่อนเขียน — กฎวัน + วันเริ่มต้องให้รอบ ≥ 1 ในหน้าต่างที่ตัวสร้างรอบใช้ (materializeCore ใน departures.ts:
      //   [วันเริ่ม, วันนี้ + departureHorizonDays) ขยายด้วย expandSchedule ตัวเดียวกัน · วันเริ่ม ≥ พรุ่งนี้ จึงไม่มีรอบที่ผ่านไปแล้ว)
      //   ได้ 0 รอบ ⇒ ไม่สร้างอะไร · ชี้ช่องวันเริ่ม (0 รอบเกิดได้เมื่อช่วงจากวันเริ่มถึงขอบสั้นกว่า 7 วันเท่านั้น — วันเริ่มที่เร็วขึ้นแก้ได้ทุกกฎ)
      const shape = { rule: v.rule, exceptions: [], dateFrom: v.dateFrom, dateTo: null, departTimeMin: hhmmToMin(v.startHhmm), capacity: v.capacity, minPax: null };
      // มติรอบ 15 Z2: ร้านปิดการสร้างรอบล่วงหน้า (horizon = null) ⇒ ตัวช่วยสร้างรอบไม่ได้ — ปฏิเสธก่อนเขียน (ทำต่อทริปที่มีอยู่ไม่ผ่านทางนี้)
      if (typeof horizon !== "number") return fail("STATE_CONFLICT", { reason: "HORIZON_OFF" });
      const win = { fromYmd: v.dateFrom, toYmdExclusive: addDaysYmd(today, horizon) };
      const why = v.rule.kind === "WEEKLY" ? { reason: "NO_WEEKDAY_IN_WINDOW" } : {}; // Z4: รายสัปดาห์ 0 รอบ = วันที่เลือกไม่ตกในช่วง
      if (expandSchedule(shape, win).length === 0) return fail("INVALID_INPUT", { field: "dateFrom", ...why });
      resumed = false;
      const slug = setupSlugOf(v.titleTh, token);
      let r: Awaited<ReturnType<typeof createProduct>> | null = null;
      try {
        r = await createProduct(tc, { unitId: g.unitId, productType: "TOUR", slug, title: { th: v.titleTh } });
      } catch {
        return partFailed("PRODUCT", null, "EXCEPTION");
      }
      if (r.ok) product = { id: r.id, slug };
      else if (r.code === "SLUG_TAKEN") {
        product = await byToken(); // อีกคำขอของ token เดียวกันสร้างไปก่อน ⇒ ทำต่อตัวนั้น
        if (!product) return fail("SLUG_CONFLICT");
        if (await tokenDiffers(product.id)) return fail("NOT_RESUMABLE"); // X1: อีกคำขอของ token นี้ทำครบไปแล้วด้วยค่าอื่น
        resumed = true;
      } else return partFailed("PRODUCT", null, r.code);
    }
  }
  const productId = product.id;
  const stage = async <T>(st: PartStage, fn: () => Promise<T>): Promise<T | Fail> => {
    try {
      return await fn();
    } catch {
      return partFailed(st, productId, "EXCEPTION");
    }
  };

  // ── 2) ตัวเลือก: มีตัวเปิด ⇒ ตัว sortOrder ต่ำสุด · ไม่มี ⇒ สร้าง แล้วถ้าไม่ใช่ตัวแรก (อีกคำขอสร้างก่อน) ⇒ ปิดตัวเอง (D-9 · m-4) ──
  const activeOptions = () => g.db.tripOption.findMany({ where: { productId, active: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true } });
  const optionId = await stage("OPTION", async (): Promise<string | Fail> => {
    const cur = await activeOptions();
    if (cur[0]) return cur[0].id;
    if (noSched) return fail("INVALID_INPUT", { field: "startHhmm" }); // V5: ตัวเลือกหายระหว่างทาง ⇒ ปฏิเสธ
    const locales = valueOf(s, "trips.general.customerLocales");
    const name = Array.isArray(locales) && locales.includes("en") ? { th: "รอบปกติ", en: "Standard" } : { th: "รอบปกติ" };
    const co = await createOption(tc, { unitId: g.unitId, productId, name, durationMin: hhmmToMin(v.endHhmm) - hhmmToMin(v.startHhmm) });
    if (!co.ok) return partFailed("OPTION", productId, co.code);
    const first = (await activeOptions())[0]?.id ?? co.id;
    if (first !== co.id) {
      const off = await setOptionActive(tc, { unitId: g.unitId, optionId: co.id, active: false });
      if (!off.ok) return partFailed("OPTION", productId, off.code);
    }
    return first;
  });
  if (isFail(optionId)) return optionId;

  // ── 3) ราคา ADULT (+ CHILD เมื่อแก้) แถวฐาน THB — มีแถวฐานของประเภทนั้นแล้ว ⇒ คงไว้ + บอกใน priceKept (E4 · เขียนเฉพาะชิ้นที่ขาด) ──
  const priced = await stage("PRICE_ADULT", async (): Promise<CreateOk["priceKept"] | Fail> => {
    const [pax, rows] = await Promise.all([
      g.db.tripPaxType.findMany({ where: { productId, active: true, code: { in: ["ADULT", "CHILD"] } }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true, code: true } }),
      g.db.tripPrice.findMany({ where: { productId, ...BASE_PRICE_WHERE }, select: { paxTypeId: true, amountMinor: true } }),
    ]);
    const kept: CreateOk["priceKept"] = [];
    const sc = sellCtx(g, "COUNTER", now);
    const want: [PartStage, "ADULT" | "CHILD", number | null | undefined][] = [["PRICE_ADULT", "ADULT", v.adultPriceSatang], ["PRICE_CHILD", "CHILD", v.childPriceSatang]];
    for (const [st, code, amount] of want) {
      if (amount === null) continue;
      const pt = pax.find((x) => x.code === code);
      if (!pt) return partFailed(st, productId, `NO_${code}_PAX_TYPE`);
      const existing = rows.find((r) => r.paxTypeId === pt.id || (code === "ADULT" && r.paxTypeId === null));
      if (existing) {
        kept.push({ code, amountSatang: existing.amountMinor });
        continue;
      }
      if (amount === undefined) return fail("INVALID_INPUT", { field: "adultPriceSatang" }); // T3: ราคาฐานหายระหว่างทาง ⇒ ปฏิเสธ ไม่เขียนราคาแทน
      // ลำดับ ADULT → CHILD (ตั้งใจ await ทีละตัว · ≤ 2 รอบ) · throw ⇒ null
      const r = await setPrice(sc, { productId, paxTypeId: pt.id, ...BASE_PRICE, currency: "THB", amountMinor: amount }).catch(() => null);
      if (!r?.ok) return partFailed(st, productId, r ? r.code : "EXCEPTION");
    }
    return kept;
  });
  if (isFail(priced)) return priced;

  // ── 4) กฎรอบ: มีแล้ว ⇒ ใช้ตัวแรก (ไม่แก้) · สร้างแล้วไม่ใช่ตัวแรก (อีกคำขอสร้างก่อน) ⇒ พักกฎของตัวเอง แล้วใช้ตัวแรก ก่อนสร้างรอบ (E1 · แบบ D-9) ──
  //   5) รอบ ≤ MATERIALIZE_ACTION_MAX_CHUNKS ช่วง (ที่เหลืองานรายวัน)
  const firstSchedule = () => g.db.tripSchedule.findFirst({ where: { productId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } });
  const sched = await stage("SCHEDULE", async (): Promise<{ id: string; created: boolean } | Fail> => {
    const cur = await firstSchedule();
    if (cur) return { id: cur.id, created: false };
    if (noSched) return fail("INVALID_INPUT", { field: "capacity" }); // V5: กฎรอบหายระหว่างทาง ⇒ ปฏิเสธ
    const r = await createSchedule(tc, { unitId: g.unitId, productId, optionId, rule: v.rule, departTimeMin: hhmmToMin(v.startHhmm), capacity: v.capacity, dateFrom: v.dateFrom }, { now });
    if (!r.ok) return partFailed("SCHEDULE", productId, r.code);
    const first = (await firstSchedule())?.id ?? r.id;
    if (first === r.id) return { id: r.id, created: true };
    const off = await pauseSchedule(tc, { unitId: g.unitId, scheduleId: r.id }, { now });
    return off.ok ? { id: first, created: false } : partFailed("SCHEDULE", productId, off.code);
  });
  if (isFail(sched)) return sched;
  const created = await stage("MATERIALIZE", async (): Promise<{ n: number; any: boolean } | Fail> => {
    const has = await g.db.tripDeparture.findFirst({ where: { productId, startsAt: { gt: now }, status: { not: "CANCELLED" } }, select: { id: true } });
    if (has && !sched.created) return { n: 0, any: true };
    const r = await materializeSchedule(tc, { unitId: g.unitId, scheduleId: sched.id }, { now, maxChunks: MATERIALIZE_ACTION_MAX_CHUNKS });
    return r.ok ? { n: r.created.length, any: !!has || r.created.length > 0 } : partFailed("MATERIALIZE", productId, r.code);
  });
  if (isFail(created)) return created;
  // X1 r7: ทำต่อ/เล่นซ้ำที่ไม่สร้างรอบใหม่ ⇒ แนบ departuresTotal = รอบอนาคตที่เปิดอยู่จริง (จอบอก "สร้างไว้แล้ว · มีรอบ N รอบ" ไม่ใช่ "สร้าง 0 รอบ")
  if (resumed && created.n === 0) {
    const departuresTotal = await g.db.tripDeparture.count({ where: { productId, startsAt: { gt: now }, status: { not: "CANCELLED" } } });
    const stored = (await g.db.tripProduct.findUnique({ where: { id: productId }, select: { title: true } }))?.title; // r7b: ชื่อที่บันทึก (จอบอกชื่อ · ชื่อที่กรอกครั้งนี้ไม่ถูกบันทึก)
    const replay: CreateOk & { departuresTotal: number; title: Record<string, unknown>; titleDiffers: boolean } = { ok: true, productId, productSlug: product.slug, resumed, departuresCreated: 0, complete: created.any, priceKept: priced, departuresTotal, title: isRec(stored) ? stored : {}, titleDiffers: i18nTh(stored).trim() !== v.titleTh };
    return replay;
  }
  return { ok: true, productId, productSlug: product.slug, resumed, departuresCreated: created.n, complete: created.any, priceKept: priced };
}

// ═══════════════ ขั้น 3 · พร้อมเพย์ระดับร้าน (เฉพาะเมื่อยังไม่มี · D-6) ═══════════════
async function saveSetupPromptpayRun(ctx: Ctx, input: unknown, _opts?: Opts): Promise<{ ok: true; masked: string } | Fail> {
  const g = await gateOf(ctx, input);
  if (isFail(g)) return g;
  // ด่านรวม = ด่านเดียว (savePaymentProfile ไม่ตรวจสิทธิ์) · ตัดสินจาก role ของสมาชิกภาพสด ไม่ใช่ permissions JSON
  if (!canManagePaymentProfile(g.member)) return fail("FORBIDDEN", { missing: ["role:OWNER|MANAGER"] });
  const p = saveSetupPromptpayInput.safeParse(input);
  if (!p.success) return fail("INVALID_INPUT");
  if (!isValidPromptPayId(p.data.promptpayId)) return fail("PROMPTPAY_INVALID");
  // U1 (มติรอบ 7 · r5 มติรอบ 10): "ตรวจ + บันทึก" ใต้ pg_advisory_xact_lock ต่อร้าน · ล็อกปล่อยเมื่อธุรกรรมนี้จบเท่านั้น (fn รอ savePaymentProfile จนจบ/ล้มเสมอ)
  //   savePaymentProfile ใช้อีก connection ของ pool (pg.Pool ของ PrismaPg: max 10 · connectionTimeoutMillis 0 = รอไม่จำกัด · ไคลเอนต์ QC ไม่ตั้ง transactionOptions ⇒ 5 วิ/2 วิ)
  //   เหตุ R-7b: ผู้รอล็อก 10 รายยึด connection ครบ pool ⇒ การอ่าน/บันทึกของผู้ถือรอ connection จนธุรกรรมหมดเวลา 5 วิ ⇒ ล็อกหลุดขณะการเขียนค้าง ⇒ เขียนซ้ำ/ทับ
  //   r5: (1) ppSlot ≤ 2 คำขอต่อโปรเซสถือ connection ⇒ ทางนี้ใช้ ≤ 2×3 = 6 < 10 ⇒ การบันทึกไม่ต้องรอ connection ที่ทางนี้ยึด
  //   (2) lock_timeout 8 วิ < timeout ธุรกรรม 30 วิ (maxWait 10 วิ) · (3) ทางล้มทุกทาง = BUSY ยกเว้นแถวเป็นเลขของคำขอนี้ที่เขียนแล้ว = ok
  const mine = p.data.promptpayId.trim(), st = { wrote: false };
  const r = await ppSlot(async () => {
    try {
      return await g.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('lock_timeout', '8s', true) AS "t"`;
        await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('trips.setup.promptpay'), hashtext(${g.tenantId}))`;
        return promptpaySaveLocked(g, p, mine, st);
      }, { maxWait: 10_000, timeout: 30_000 });
    } catch {
      return st.wrote ? promptpayMine(g, mine) : fail("BUSY");
    }
  });
  return r ?? fail("BUSY");
}
const PP_SLOTS = 2; let ppUsed = 0; const ppWait: (() => void)[] = [];
/** U1 r5: ช่องจำกัดต่อโปรเซส (ทุกร้าน) — รอช่องเกิน 10 วิ ⇒ null (= BUSY · ไม่เริ่มงาน) */
async function ppSlot<T>(fn: () => Promise<T>): Promise<T | null> {
  if (ppUsed < PP_SLOTS) ppUsed++;
  else if (!(await new Promise<boolean>((res) => { const go = () => { clearTimeout(t); res(true); }; const t = setTimeout(() => { ppWait.splice(ppWait.indexOf(go), 1); res(false); }, 10_000); ppWait.push(go); }))) return null;
  try { return await fn(); } finally { const next = ppWait.shift(); if (next) next(); else ppUsed--; }
}
/** U1 r5: การเขียนของคำขอนี้ลงแล้ว (แถว = เลขของคำขอนี้) ⇒ ok · อื่น/อ่านไม่ได้ ⇒ BUSY (ไม่ตอบ RECEIVER_EXISTS ให้การเขียนของตัวเอง) */
const promptpayMine = async (g: TripsUnitGate, mine: string): Promise<{ ok: true; masked: string } | Fail> =>
  ((await getPaymentProfile({ tenantId: g.tenantId }).catch(() => null))?.promptpayId ?? "").trim() === mine ? { ok: true, masked: maskPromptPayId(mine) ?? "" } : fail("BUSY");
/** U1: เรียกใต้ล็อกของ saveSetupPromptpayRun เท่านั้น — ตรวจ "มีผู้รับแล้ว" ซ้ำแล้วบันทึก (บรรทัดเดิมของ T1.9a) */
async function promptpaySaveLocked(g: TripsUnitGate, p: { data: { promptpayId: string; displayName?: string } }, mine: string, st: { wrote: boolean }): Promise<{ ok: true; masked: string } | Fail> {
  const [rc, pp] = await Promise.all([receiverFor({ tenantId: g.tenantId }, g.unitId), getPaymentProfile({ tenantId: g.tenantId })]);
  if (rc !== null || (pp?.promptpayId ?? "").trim() !== "") return fail("RECEIVER_EXISTS");
  try {
    st.wrote = true; // r5: ตั้งก่อนเรียก — throw หลังแถวลงแล้วก็นับเป็นการเขียนของคำขอนี้
    const row = await savePaymentProfile({ tenantId: g.tenantId, actorUserId: g.actorUserId }, { promptpayId: p.data.promptpayId, ...(p.data.displayName ? { displayName: p.data.displayName } : {}) });
    return { ok: true, masked: maskPromptPayId(row.promptpayId) ?? "" };
  } catch {
    // E2 (r5 มติรอบ 10): throw ที่นี่ = ฐานสะดุด — อ่านซ้ำ: แถวเป็นเลขของคำขอนี้ (เขียนลงแล้ว) = ok · อื่น = BUSY (ไม่ส่งข้อความดิบออก)
    const again = await getPaymentProfile({ tenantId: g.tenantId }).catch(() => null);
    return (again?.promptpayId ?? "").trim() === mine ? { ok: true, masked: maskPromptPayId(mine) ?? "" } : fail("BUSY");
  }
}

// ═══════════════ ขั้น 4 · เปิดรับจองออนไลน์ (ช่องทางติดต่อ → เผยแพร่ → สวิตช์ · กดซ้ำข้ามชิ้นที่เสร็จ) ═══════════════
type OpenOk = { ok: true; published: boolean; switched: boolean; contactSaved: boolean; confirmMode: string; bookUrl: string; productUrl: string };
/** รอบขายได้ (OPEN/GUARANTEED · อนาคต · + ก่อนปิดรับเมื่อขอ) เรียงเวลา ไม่เกิน take แถว */
const sellableDepartures = (g: TripsUnitGate, productId: string, now: Date, beforeCutoff: boolean, take: number) =>
  g.db.tripDeparture.findMany({
    where: { productId, status: { in: SELLABLE_STATUSES }, startsAt: { gt: now }, ...(beforeCutoff ? { OR: [{ cutoffAt: null }, { cutoffAt: { gt: now } }] } : {}) },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: { id: true, startsAt: true, endsAt: true, stopSell: true },
    take,
  });
/** E6: ลองเป็นลูกค้าข้ามรอบที่หยุดขายช่อง WEB (ตัวตีความเดียวของ departures-core) · มองล่วงหน้า 31 รอบ */
const PREVIEW_LOOKAHEAD = 31;

async function openSetupBookingRun(ctx: Ctx, input: unknown, opts?: Opts): Promise<OpenOk | Fail> {
  const g = await gateOf(ctx, input);
  if (isFail(g)) return g;
  const p = openSetupBookingInput.safeParse(input); // m-13: รูป contact ตรวจก่อนเขียนอะไร
  if (!p.success) return fail("INVALID_INPUT");
  const now = nowOf(opts);
  const prod = await g.db.tripProduct.findFirst({ where: { id: p.data.productId, status: { in: ["DRAFT", "ACTIVE"] } }, select: { id: true, slug: true, status: true } });
  if (!prod) return fail("NOT_FOUND");
  const missing = missingOf(g, prod.status === "DRAFT" ? ["trips.settings.edit", "trips.product.publish"] : ["trips.settings.edit"]);
  if (missing.length) return fail("FORBIDDEN", { missing });
  const [rc, dep, s, shop, adults, basePrices] = await Promise.all([
    receiverFor({ tenantId: g.tenantId }, g.unitId),
    sellableDepartures(g, prod.id, now, false, 1),
    resolveSettings({ tenantId: g.tenantId }, ["trips.public.shopContact", "trips.public.bookingEnabled", "trips.sell.confirmMode"], { unitId: g.unitId, productId: prod.id }, now),
    tenantDb({ tenantId: g.tenantId }).tenant.findFirst({ where: { id: g.tenantId }, select: { slug: true } }),
    g.db.tripPaxType.findMany({ where: { productId: prod.id, code: "ADULT" }, select: { id: true } }),
    g.db.tripPrice.findMany({ where: { productId: prod.id, ...BASE_PRICE_WHERE }, select: { paxTypeId: true } }),
  ]);
  if (!rc) return fail("NO_RECEIVER");
  if (!dep.length) return fail("NO_FUTURE_DEPARTURE");
  // E4: ไม่มีราคาฐานผู้ใหญ่ (หรือแถวฐานไม่ระบุประเภทคน) ⇒ ไม่เผยแพร่ — หน้าจองจะแสดงทริปที่คิดราคาไม่ได้
  if (!basePrices.some((r) => r.paxTypeId === null || adults.some((a) => a.id === r.paxTypeId))) return fail("NO_PRICE");
  const tc = tripCtx(g);
  const save = (key: string, value: unknown) => saveTripsSettings(tc, { unitId: g.unitId, changes: [{ key, scope: "UNIT", scopeId: g.unitId, value }] });
  const run = async (st: PartStage, fn: () => Promise<{ ok: boolean; code?: string }>): Promise<Fail | null> => {
    try {
      const r = await fn();
      return r.ok ? null : partFailed(st, prod.id, causeOf(r));
    } catch {
      return partFailed(st, prod.id, "EXCEPTION");
    }
  };
  const cur = valueOf(s, "trips.public.shopContact");
  const contactEmpty = !isRec(cur) || ["phone", "line", "address"].every((k) => cur[k] === null || cur[k] === undefined);
  const c = p.data.contact;
  const contactSaved = !!c && (c.phone !== null || c.line !== null) && contactEmpty;
  if (contactSaved) {
    const f = await run("CONTACT", () => save("trips.public.shopContact", { phone: c.phone, line: c.line, address: null }));
    if (f) return f;
  }
  const published = prod.status === "DRAFT";
  if (published) {
    const f = await run("PUBLISH", () => publishProduct(tc, { unitId: g.unitId, productId: prod.id }));
    if (f) return f;
  }
  const switched = valueOf(s, "trips.public.bookingEnabled") !== true;
  if (switched) {
    const f = await run("BOOKING_SWITCH", () => save("trips.public.bookingEnabled", true));
    if (f) return f;
  }
  const origin = appOrigin();
  const shopSlug = shop?.slug ?? "";
  return { ok: true, published, switched, contactSaved, confirmMode: String(valueOf(s, "trips.sell.confirmMode") ?? "AUTO"), bookUrl: bookShopUrl(origin, shopSlug), productUrl: bookProductUrl(origin, shopSlug, prod.slug) };
}

// ═══════════════ ขั้น 4 · ลองเป็นลูกค้า (จำลอง · 0 คำสั่งเขียน · actor STAFF ⇒ คิดราคาสินค้า DRAFT ได้ · M-6) ═══════════════
export type SetupPreviewVM = {
  departure: { localDate: string; startHhmm: string; endHhmm: string };
  lines: { labelTh: string; labelEn: string | null; paxCode: string; qty: number; unitSatang: number; totalSatang: number }[];
  totalSatang: number;
  passThroughSatang: number;
  holdMinutes: number | null;
  cutoffText: string;
  /** มติรอบ 5 R1: ค่าดิบของปิดรับ — จอ T1.9b ประกอบข้อความตามภาษา (cutoffText ไทยคงเดิม) */
  cutoff: { daysBefore: number; atMin: number } | null;
  ladder: unknown;
  confirmMode: string;
};

async function previewSetupBookingRun(ctx: Ctx, input: unknown, opts?: Opts): Promise<{ ok: true; preview: SetupPreviewVM } | Fail> {
  const g = await gateOf(ctx, input);
  if (isFail(g)) return g;
  if (!g.canAny(PRODUCT_VIEW_ANY)) return fail("FORBIDDEN", { missing: [...PRODUCT_VIEW_ANY] });
  const p = previewSetupBookingInput.safeParse(input);
  if (!p.success) return fail("INVALID_INPUT");
  const now = nowOf(opts);
  const prod = await g.db.tripProduct.findFirst({ where: { id: p.data.productId }, select: { id: true, status: true } });
  if (!prod) return fail("NOT_FOUND");
  const [deps, pax, tz, s] = await Promise.all([
    prod.status === "ARCHIVED" ? Promise.resolve([]) : sellableDepartures(g, prod.id, now, true, PREVIEW_LOOKAHEAD),
    g.db.tripPaxType.findMany({ where: { productId: prod.id, active: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true, code: true, label: true } }),
    tzOf(g),
    resolveSettings({ tenantId: g.tenantId }, ["trips.sell.holdMinutes", "trips.sell.cutoff", "trips.sell.confirmMode"], { unitId: g.unitId, productId: prod.id }, now),
  ]);
  const dep = deps.find((d) => !stopSellBlocks(d.stopSell, "WEB", null, now));
  if (!dep) return fail("NO_SELLABLE_DEPARTURE", { reason: "NO_DEPARTURE" });
  const want = pax.filter((x) => (TRIPS_PRICE_EXAMPLE_DEFAULT.pax[x.code] ?? 0) > 0).map((x) => ({ paxTypeId: x.id, qty: TRIPS_PRICE_EXAMPLE_DEFAULT.pax[x.code] }));
  if (!want.length) return fail("NO_SELLABLE_DEPARTURE", { reason: "NO_PAX_TYPE" });
  const q = await quoteTripLine(sellCtx(g, "WEB", now), { productKind: "TRIP", unitId: g.unitId, productId: prod.id, slotId: dep.id, pax: want });
  if (!q.ok) return fail("NO_SELLABLE_DEPARTURE", { reason: q.code });
  const labelOf = new Map(pax.map((x) => [x.id, isRec(x.label) ? x.label : {}]));
  const codeOf = new Map(pax.map((x) => [x.id, x.code])); // V12: จอ en ไม่มีชื่อ en ⇒ ป้ายตามรหัสประเภทคน (ไม่ตกเป็นไทย)
  const start = utcToLocal(tz, dep.startsAt);
  const hold = valueOf(s, "trips.sell.holdMinutes");
  const preview: SetupPreviewVM = {
    departure: { localDate: start.ymd, startHhmm: minToHhmm(start.minutes), endHhmm: minToHhmm(utcToLocal(tz, dep.endsAt).minutes) },
    lines: q.value.items
      .filter((it) => it.kind === "SEAT")
      .map((it) => {
        const l = labelOf.get(it.paxTypeId ?? "") ?? {};
        return { labelTh: typeof l.th === "string" ? l.th : it.label, labelEn: typeof l.en === "string" ? l.en : null, paxCode: codeOf.get(it.paxTypeId ?? "") ?? "", qty: it.qty, unitSatang: it.unitMinor, totalSatang: it.amountSatang };
      }),
    totalSatang: q.value.totals.payableSatang,
    passThroughSatang: q.value.totals.passThroughSatang,
    holdMinutes: typeof hold === "number" ? hold : null,
    cutoffText: cutoffTextOf(valueOf(s, "trips.sell.cutoff")),
    cutoff: cutoffRawOf(valueOf(s, "trips.sell.cutoff")),
    ladder: q.value.cancelLadder,
    confirmMode: String(valueOf(s, "trips.sell.confirmMode") ?? "AUTO"),
  };
  return { ok: true, preview };
}

// ═══════════════ E6: ทุกบริการคืนผล ไม่ throw — การอ่าน/เขียนที่หลุด try (ด่าน · ค่าตั้ง · ข้อเท็จจริง) ⇒ BUSY (ไม่ส่งข้อความดิบออก) ═══════════════
const guarded =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  (...a: A): Promise<R | Fail> =>
    fn(...a).catch(() => fail("BUSY"));
export const loadSetupGate = guarded(loadSetupGateRun);
export const loadSetupVM = guarded(loadSetupVMRun);
export const applySetupType = guarded(applySetupTypeRun);
export const createSetupProduct = guarded(createSetupProductRun);
export const saveSetupPromptpay = guarded(saveSetupPromptpayRun);
export const openSetupBooking = guarded(openSetupBookingRun);
export const previewSetupBooking = guarded(previewSetupBookingRun);
