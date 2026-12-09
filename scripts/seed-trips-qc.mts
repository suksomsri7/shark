// seed-trips-qc.mts — ร้านตัวอย่างของ RUN TRIPS (ใบ P0.1) บนฐาน qc-trips
//
// ใช้ (ผู้เรียกครอบล็อกคิวเอง — seed ไม่ถือล็อก):
//   bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/seed-trips-qc.mts
//
// สร้างอะไร (ค่าทั้งหมดอยู่ที่ `scripts/trips-fixture.mts` — แก้ที่นั่นที่เดียว):
//   • ร้าน "อันดามันไดฟ์" (andaman-dive) หน่วย BOOKING 1 · เจ้าของ + ไกด์ · Party: เอเจนซี่ PTD + Blue Planet + ลูกค้า 7 คนจากภาพ
//   • ร้าน "อควาเรียมอันดามัน" (andaman-aquarium) หน่วย TICKET 1 · เจ้าของ + พนักงานประตู · Party: ภัทรา (ชื่อซ้ำข้ามร้านโดยตั้งใจ)
//     + TicketEvent รอบ 13:00 · TicketType ผู้ใหญ่ 350 / เด็ก 200 / ผู้สูงอายุ 200 ผ่าน `ticket/service` ของจริง
//   • ตาราง trips/agency ยังไม่มี (ใบ T0.1) ⇒ ใบนี้ไม่สร้างรอบ/การจอง/สัญญาเอเจนซี่
//   • TRIPS T0.2 ▸ หน่วยที่สองของอันดามันไดฟ์ ชนิด TRIPS (andaman-dive-trips) + แม่แบบค่าตั้ง trips DIVE_SHOP (KEEP_CUSTOM)
//     + สินค้า 4 ตัวของจอ 16 (`TRIPS_SEED_PRODUCTS`) **ผ่าน facade `@/lib/modules/trips`** ด้วยเจ้าของร้าน · รันซ้ำ = อ่านเทียบแล้วแก้เฉพาะที่ต่าง ◂
//
// กติกา:
//   🔴 รันซ้ำ = ไม่มีแถวเพิ่ม และไม่มีการเขียน — อ่านมาเทียบก่อน ต่างเท่านั้นถึงเขียน
//   🔴 ไม่แตะแถวของร้านอื่น · ไม่ลบอะไรเลย (แถวนอกฟิกซ์เจอร์ = แจ้งเตือนเฉย ๆ)
//   ผลท้ายไฟล์: `scripts/trips-expected.json` (id ที่ข้อสอบใช้) · บรรทัด `SEED_SUMMARY {...}` · `JSON_SUMMARY {...}`
import { writeFileSync } from "node:fs";
import { Prisma } from "@prisma/client"; // ── L1.1 liveaboard ── DbNull ◂
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import {
  AQUARIUM_PARTIES,
  AQUARIUM_PRODUCT,
  DIVE_PARTIES,
  SEED_TICKET_EVENT,
  SHOP_AQUARIUM,
  SHOP_DIVE,
  TRIPS_ACCEPTED_AT,
  TRIPS_EMAILS,
  TRIPS_SEED_PRODUCTS,
  SHOP_KATA, // ── T1.9 setup ──
  assertFixtureArithmetic,
  // ── T0.5 pricing ──
  PRODUCT_RACHA,
  RACHA_DEPARTURE_PRICE_1231,
  RACHA_SEASONS,
  // ── /T0.5 pricing ──
  type SeedProduct,
  type FixtureParty,
  type FixtureUnit,
  type FixtureUser,
  // ── T0.3 departures ──
  CALENDAR_WEEK_1111,
  TRIPS_AS_OF,
  TRIPS_SEED_CANCEL_REASON,
  TRIPS_SEED_COUNTER_CUTOFF,
  TRIPS_SEED_MATERIALIZE_AT,
  TRIPS_SEED_RESOURCES,
  TRIPS_SEED_SCHEDULES,
  TRIPS_SEED_SIMILAN,
  // ── /T0.3 departures ──
  // ── T1.1 screens ──
  TRIPS_SEED_CONFIRMATION,
  TRIPS_SEED_PAYMENT_PROFILE,
  TRIPS_SEED_PICKUP_ZONES,
  TRIPS_SEED_RACHA_INFANT_SATANG,
  TRIPS_SEED_SHOP_PARK_RATES,
  TRIPS_SEED_SIMILAN_PAY,
  // ── /T1.1 screens ──
  // ── T0.6 booking ──
  BOOKING_TR_0142,
  DEPARTURE_RACHA_1114,
  // ── /T0.6 booking ──
  SHOP_RUNS, // ── T1.4b runs ──
  LIVEABOARD_SEED, // ── L1.1 liveaboard ──
} from "./trips-fixture.mjs";

const TRIPS_EXPECTED_PATH = "scripts/trips-expected.json";

// ด่านฐาน: ไม่ใช่ qc-trips (prod / QC ของ RUN อื่น / host อื่น / QC_ENV_FILE=.env) ⇒ exit 4 ก่อนแตะฐาน
loadTripsQcEnv("seed-trips-qc");
// เลขในฟิกซ์เจอร์ผิด ⇒ ไม่ seed
assertFixtureArithmetic();

const { prisma } = await import("@/lib/core/db");
const ticket = await import("@/lib/modules/ticket/service");
const trips = await import("@/lib/modules/trips"); // TRIPS T0.2 ▸ สินค้าผ่าน facade เท่านั้น ◂
const settings = await import("@/lib/core/settings");

const t0 = Date.now();
const created: Record<string, number> = {};
const updated: Record<string, number> = {};
const bump = (m: Record<string, number>, k: string, n = 1) => (m[k] = (m[k] ?? 0) + n);

const canon = (v: unknown): string =>
  JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) : x,
  );
function diff<W extends Record<string, unknown>>(cur: Record<string, unknown>, want: W): Partial<W> {
  const out: Partial<W> = {};
  for (const k of Object.keys(want) as (keyof W & string)[]) if (canon(cur[k]) !== canon(want[k])) out[k] = want[k];
  return out;
}
const has = (o: object) => Object.keys(o).length > 0;

// ═══════════════ ร้าน · หน่วย · ผู้ใช้ ═══════════════
async function ensureTenant(t: { id: string; slug: string; name: string }) {
  const bySlug = await prisma.tenant.findUnique({ where: { slug: t.slug } });
  if (bySlug && bySlug.id !== t.id) throw new Error(`slug ${t.slug} ถูกร้านอื่นใช้อยู่ (id ${bySlug.id}) — ไม่แตะ หยุด`);
  const row = bySlug ?? (await prisma.tenant.findUnique({ where: { id: t.id } }));
  if (!row) {
    bump(created, "tenant");
    await prisma.tenant.create({ data: { id: t.id, slug: t.slug, name: t.name } });
    return;
  }
  const d = diff(row, { slug: t.slug, name: t.name, status: "ACTIVE" as const });
  if (has(d)) {
    bump(updated, "tenant");
    await prisma.tenant.update({ where: { id: t.id }, data: d });
  }
}

async function ensureUnit(tenantId: string, u: FixtureUnit) {
  const row = await prisma.businessUnit.findUnique({ where: { id: u.id } });
  if (row && row.tenantId !== tenantId) throw new Error(`หน่วย ${u.id} เป็นของร้านอื่น (${row.tenantId}) — หยุด`);
  if (!row) {
    const clash = await prisma.businessUnit.findFirst({ where: { tenantId, slug: u.slug } });
    if (clash) throw new Error(`slug ${u.slug} ในร้าน ${tenantId} ถูกหน่วย ${clash.id} ใช้อยู่ — หยุด`);
    bump(created, "businessUnit");
    await prisma.businessUnit.create({ data: { id: u.id, tenantId, type: u.type, slug: u.slug, name: u.name } });
    return;
  }
  const d = diff(row, { type: u.type, slug: u.slug, name: u.name, status: "ACTIVE" as const });
  if (has(d)) {
    bump(updated, "businessUnit");
    await prisma.businessUnit.update({ where: { id: u.id }, data: d });
  }
}

async function ensureUser(tenantId: string, u: FixtureUser) {
  const byEmail = await prisma.user.findUnique({ where: { email: u.email } });
  if (byEmail && byEmail.id !== u.userId) throw new Error(`อีเมล ${u.email} เป็นของผู้ใช้อื่น (id ${byEmail.id}) — ไม่แตะ หยุด`);
  if (!byEmail) {
    bump(created, "user");
    await prisma.user.create({ data: { id: u.userId, email: u.email, name: u.name } });
  } else if (byEmail.name !== u.name) {
    bump(updated, "user");
    await prisma.user.update({ where: { id: u.userId }, data: { name: u.name } });
  }
  const acceptedAt = new Date(TRIPS_ACCEPTED_AT);
  const unitAccess: string[] = [...u.unitAccess];
  const permissions: Record<string, boolean> = { ...u.permissions };
  const m = await prisma.membership.findUnique({ where: { userId_tenantId: { userId: u.userId, tenantId } } });
  if (!m) {
    bump(created, "membership");
    await prisma.membership.create({ data: { id: u.membershipId, userId: u.userId, tenantId, role: u.role, unitAccess, permissions, invitedAt: acceptedAt, acceptedAt } });
  } else {
    const d: Record<string, unknown> = diff(m, { role: u.role, unitAccess, permissions });
    if (!m.acceptedAt) d.acceptedAt = acceptedAt;
    if (has(d)) {
      bump(updated, "membership");
      await prisma.membership.update({ where: { id: m.id }, data: d });
    }
  }
  const stray = await prisma.membership.count({ where: { userId: u.userId, tenantId: { not: tenantId } } });
  if (stray) throw new Error(`ผู้ใช้ ${u.email} มี membership ในร้านอื่น ${stray} แถว — ผิดฟิกซ์เจอร์ หยุด`);
}

// ═══════════════ Party (id ตายตัว — findOrCreate ไม่ idempotent เมื่อไม่มีเบอร์/อีเมล/เลขภาษี) ═══════════════
async function ensureParties(tenantId: string, list: readonly FixtureParty[]) {
  for (const p of list) {
    const row = await prisma.party.findUnique({ where: { id: p.id } });
    if (row && row.tenantId !== tenantId) throw new Error(`Party ${p.id} เป็นของร้านอื่น (${row.tenantId}) — หยุด`);
    const want = { kind: p.kind, name: p.name, mergedIntoId: null };
    if (!row) {
      bump(created, "party");
      await prisma.party.create({ data: { id: p.id, tenantId, ...want } });
      continue;
    }
    const d = diff(row, want);
    if (has(d)) {
      bump(updated, "party");
      await prisma.party.update({ where: { id: p.id }, data: d });
    }
  }
  const extra = await prisma.party.count({ where: { tenantId, id: { notIn: list.map((p) => p.id) } } });
  if (extra) console.log(`⚠️ ร้าน ${tenantId} มี Party นอกฟิกซ์เจอร์ ${extra} แถว (ไม่ลบ — ข้อสอบใบอื่นอาจสร้าง)`);
}

// ═══════════════ ตั๋ว (ผ่าน ticket/service ของจริง) ═══════════════
async function ensureTickets(tenantId: string, unitId: string) {
  const ctx = { tenantId, unitId };
  const startAt = new Date(SEED_TICKET_EVENT.startAt);
  const events = await prisma.ticketEvent.findMany({ where: { tenantId, unitId, name: SEED_TICKET_EVENT.name }, orderBy: { createdAt: "asc" } });
  if (events.length > 1) throw new Error(`อีเวนต์ "${SEED_TICKET_EVENT.name}" ซ้ำ ${events.length} แถว — ตรวจเอง หยุด`);
  let ev = events[0];
  if (!ev) {
    bump(created, "ticketEvent");
    ev = await ticket.createEvent(ctx, { name: SEED_TICKET_EVENT.name, startAt });
  } else {
    const d = diff({ startAt: ev.startAt.toISOString(), endAt: ev.endAt, archivedAt: ev.archivedAt }, { startAt: startAt.toISOString(), endAt: null, archivedAt: null });
    if (has(d)) {
      bump(updated, "ticketEvent");
      await ticket.updateEvent(ctx, ev.id, { startAt, endAt: null });
      if (ev.archivedAt) await prisma.ticketEvent.update({ where: { id: ev.id }, data: { archivedAt: null } }); // service ไม่มีทางเลิกเก็บถาวร
    }
  }
  if (ev.status !== "PUBLISHED") {
    bump(updated, "ticketEventStatus");
    await ticket.setEventStatus(ctx, ev.id, "PUBLISHED");
  }
  const typeIds: Record<string, string> = {};
  for (const t of AQUARIUM_PRODUCT.types) {
    const rows = await prisma.ticketType.findMany({ where: { tenantId, unitId, eventId: ev.id, name: t.name }, orderBy: { createdAt: "asc" } });
    if (rows.length > 1) throw new Error(`ประเภทตั๋ว "${t.name}" ซ้ำ ${rows.length} แถว — หยุด`);
    const description = "description" in t ? t.description : null;
    let row = rows[0];
    if (!row) {
      bump(created, "ticketType");
      row = await ticket.addTicketType(ctx, ev.id, { name: t.name, priceSatang: t.priceSatang, quota: SEED_TICKET_EVENT.quota, description: description ?? undefined, sortOrder: t.sortOrder });
    } else {
      const d = diff(row, { priceSatang: t.priceSatang, quota: SEED_TICKET_EVENT.quota, description, active: true });
      if (has(d)) {
        bump(updated, "ticketType");
        await ticket.updateTicketType(ctx, row.id, d);
      }
      if (row.sortOrder !== t.sortOrder) {
        bump(updated, "ticketTypeSort");
        await prisma.ticketType.update({ where: { id: row.id }, data: { sortOrder: t.sortOrder } }); // updateTicketType ไม่รับ sortOrder
      }
    }
    typeIds[t.key] = row.id;
  }
  return { eventId: ev.id, typeIds };
}

// ═══════════════ TRIPS T0.2 ▸ หน่วย TRIPS + แม่แบบ + สินค้าจอ 16 (ผ่าน facade trips) ═══════════════
type TripsResult = { ok: true } | { ok: false; code: string; message: string };
function must<R extends TripsResult>(r: R, what: string): Extract<R, { ok: true }> {
  if (!r.ok) throw new Error(`${what}: ${r.code} ${r.message}`);
  return r as Extract<R, { ok: true }>;
}

async function ensureTripsTemplate(tenantId: string, unitId: string, owner: FixtureUser, templateKey: string) {
  const prof = await prisma.settingProfile.findFirst({ where: { tenantId, unitId, domain: "trips" }, select: { templateKey: true } });
  if (prof?.templateKey === templateKey) return;
  bump(prof ? updated : created, "settingProfileTrips");
  const r = await settings.applyTemplate(
    { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: owner.userId },
    { tenantId },
    { unitId, domain: "trips", templateKey, overwrite: "KEEP_CUSTOM" },
  );
  if (!r.ok) throw new Error(`applyTemplate trips ${templateKey}: ${JSON.stringify(r)}`);
}

type ProductDTO = Extract<Awaited<ReturnType<typeof trips.getProduct>>, { ok: true }>["product"];
async function ensureTripProduct(ctx: { tenantId: string; actorUserId: string }, unitId: string, sp: SeedProduct): Promise<string> {
  const read = async (): Promise<ProductDTO | null> => {
    const r = await trips.getProductBySlug(ctx, { unitId, slug: sp.slug });
    if (r.ok) return r.product;
    if (r.code === "NOT_FOUND") return null;
    throw new Error(`getProductBySlug ${sp.slug}: ${r.code} ${r.message}`);
  };
  const want = {
    title: sp.title,
    body: sp.body,
    meetingPoint: { text: sp.meeting },
    disclosure: sp.disclosure,
    deepDive: sp.deepDive,
    crossBorder: false,
  };
  let p = await read();
  if (!p) {
    bump(created, "tripProduct");
    must(await trips.createProduct(ctx, { unitId, slug: sp.slug, productType: sp.productType, currency: sp.currency, ...want }), `createProduct ${sp.slug}`);
    p = await read();
    if (!p) throw new Error(`สร้างสินค้า ${sp.slug} แล้วอ่านไม่เจอ`);
  } else {
    if (p.productType !== sp.productType || p.currency !== sp.currency) throw new Error(`สินค้า ${sp.slug} ชนิด/สกุลไม่ตรงฟิกซ์เจอร์ (${p.productType}/${p.currency}) — ตรวจเอง หยุด`);
    const d = diff(p as unknown as Record<string, unknown>, want);
    if (has(d)) {
      bump(updated, "tripProduct");
      must(await trips.updateProduct(ctx, { unitId, productId: p.id, ...d }), `updateProduct ${sp.slug}`);
    }
  }
  const productId = p.id;
  // ตัวเลือก (จับคู่ด้วยชื่อไทย)
  for (const o of sp.options) {
    const cur = p.options.find((x) => x.name.th === o.name.th);
    if (!cur) {
      bump(created, "tripOption");
      must(await trips.createOption(ctx, { unitId, productId, name: o.name, durationMin: o.durationMin, nights: o.nights, active: o.active }), `createOption ${o.name.th}`);
      continue;
    }
    const d = diff(cur as unknown as Record<string, unknown>, { name: o.name, durationMin: o.durationMin, nights: o.nights });
    if (has(d)) {
      bump(updated, "tripOption");
      must(await trips.updateOption(ctx, { unitId, optionId: cur.id, ...d }), `updateOption ${o.name.th}`);
    }
    if (cur.active !== o.active) {
      bump(updated, "tripOptionActive");
      must(await trips.setOptionActive(ctx, { unitId, optionId: cur.id, active: o.active }), `setOptionActive ${o.name.th}`);
    }
  }
  // รายการเสริม (จับคู่ด้วยชนิด + ชื่อไทย · ธงไม่ส่ง = จาก T44)
  for (const e of sp.extras) {
    const cur = p.extras.find((x) => x.kind === e.kind && x.name.th === e.name.th);
    if (!cur) {
      bump(created, "tripExtra");
      must(
        await trips.createExtra(ctx, { unitId, productId, kind: e.kind, basis: e.basis, mandatory: e.mandatory, priceMinor: e.priceMinor, paxPrices: e.paxPrices, name: e.name, note: e.note }),
        `createExtra ${e.name.th}`,
      );
      continue;
    }
    const d = diff(cur as unknown as Record<string, unknown>, { basis: e.basis, mandatory: e.mandatory, priceMinor: e.priceMinor, paxPrices: e.paxPrices, name: e.name, note: e.note });
    if (has(d)) {
      bump(updated, "tripExtra");
      must(await trips.updateExtra(ctx, { unitId, extraId: cur.id, ...d }), `updateExtra ${e.name.th}`);
    }
    if (!cur.active) {
      bump(updated, "tripExtraActive");
      must(await trips.setExtraActive(ctx, { unitId, extraId: cur.id, active: true }), `setExtraActive ${e.name.th}`);
    }
  }
  // สถานะ: ทุกตัว ACTIVE
  if (p.status === "ARCHIVED") {
    bump(updated, "tripProductStatus");
    must(await trips.restoreProduct(ctx, { unitId, productId }), `restoreProduct ${sp.slug}`);
  }
  if (p.status !== "ACTIVE") {
    bump(p.status === "DRAFT" && !p.publishedAt ? created : updated, "tripProductPublish");
    must(await trips.publishProduct(ctx, { unitId, productId }), `publishProduct ${sp.slug}`);
  }
  return productId;
}
// ◂ TRIPS T0.2

// ═══════════════════════════ ลงมือ ═══════════════════════════
const D = SHOP_DIVE;
const A = SHOP_AQUARIUM;

await ensureTenant(D.tenant);
await ensureUnit(D.tenant.id, D.units.main);
for (const u of D.users) await ensureUser(D.tenant.id, u);
await ensureParties(D.tenant.id, DIVE_PARTIES);

await ensureTenant(A.tenant);
await ensureUnit(A.tenant.id, A.units.main);
for (const u of A.users) await ensureUser(A.tenant.id, u);
await ensureParties(A.tenant.id, AQUARIUM_PARTIES);
const tickets = await ensureTickets(A.tenant.id, A.units.main.id);

// TRIPS T0.2 ▸ หน่วย TRIPS ของอันดามันไดฟ์ → แม่แบบ trips DIVE_SHOP → สินค้า 4 ตัว (เจ้าของร้าน · ผ่าน facade) ◂
await ensureUnit(D.tenant.id, D.units.trips);
const diveOwner = D.users[0];
await ensureTripsTemplate(D.tenant.id, D.units.trips.id, diveOwner, D.template);
const tripProductIds: Record<string, string> = {};
for (const sp of TRIPS_SEED_PRODUCTS) tripProductIds[sp.key] = await ensureTripProduct({ tenantId: D.tenant.id, actorUserId: diveOwner.userId }, D.units.trips.id, sp);
// r2 ▸ id ลูกของสินค้า seed ให้ seed ของ T0.3/T0.5 หาได้: dive.products.<slug>.{productId, options{ชื่อไทย}, paxTypes{code}, extras{kind}} ◂
type SeedProductIds = { productId: string; options: Record<string, string>; paxTypes: Record<string, string>; extras: Record<string, string> };
const tripProducts: Record<string, SeedProductIds> = {};
for (const sp of TRIPS_SEED_PRODUCTS) {
  const r = await trips.getProductBySlug({ tenantId: D.tenant.id, actorUserId: diveOwner.userId }, { unitId: D.units.trips.id, slug: sp.slug });
  if (!r.ok) throw new Error(`อ่านสินค้า ${sp.slug} หลัง seed ไม่ได้: ${r.code}`);
  const extras: Record<string, string> = {};
  for (const e of r.product.extras) extras[e.kind in extras ? `${e.kind}:${e.name.th}` : e.kind] = e.id;
  tripProducts[sp.slug] = {
    productId: r.product.id,
    options: Object.fromEntries(r.product.options.map((o) => [o.name.th, o.id])),
    paxTypes: Object.fromEntries(r.product.paxTypes.map((x) => [x.code, x.id])),
    extras,
  };
}

// ── T0.3 departures ──
// ═══════════════ รอบสัปดาห์ฟิกซ์เจอร์ (ใบ T0.3 §8) ═══════════════
// ผ่าน facade `@/lib/modules/trips` ด้วยเจ้าของร้าน (createResource · createSchedule · materializeSchedule · setDepartureStatus · cancelDeparture · createDeparture)
// ไม่เขียนตาราง Trip* ตรง (อ่านอย่างเดียว) · ทุกคำสั่งส่ง opts.now = TRIPS_AS_OF ยกเว้น materialize (TRIPS_SEED_MATERIALIZE_AT)
// ต่อจาก seed ของ T0.2 (หน่วย TRIPS + สินค้า 4 ตัว · id จาก `tripProducts` = dive.products ใน trips-expected.json) — ไม่มี ⇒ ล้ม (ไม่ข้ามเงียบ)
const tripsMod = await import("@/lib/modules/trips");
const settingsMod = await import("@/lib/core/settings");
const SEED_T6 = "trips.sell.cutoff";
const SEED_T7 = "trips.sell.minToDepart";
const seedStatusOf = (s: string) => (s.startsWith("ยกเลิก") ? "CANCELLED" : s === "เดินทางแล้ว" || s === "ออกเรือแล้ว" ? "CLOSED" : s === "ยืนยันออก" ? "GUARANTEED" : "OPEN");
const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
function mustOk<T extends { ok: boolean }>(r: T, what: string): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`seed T0.3 ${what}: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}

async function ensureTripsDepartures(): Promise<{ departureIds: Record<string, string>; resourceIds: Record<string, string> }> {
  const tenantId = D.tenant.id;
  const unitId = D.units.trips.id;
  const owner = D.users[0];
  const slugs = [...TRIPS_SEED_SCHEDULES.map((x) => x.slug), TRIPS_SEED_SIMILAN.slug];
  const prods: Record<string, { id: string; optionId: string }> = {};
  for (const slug of slugs) {
    const sp = TRIPS_SEED_PRODUCTS.find((x) => x.slug === slug);
    const ids = tripProducts[slug];
    const optName = sp?.options.find((o) => o.active)?.name.th;
    const optionId = optName ? ids?.options[optName] : undefined;
    if (!sp || !ids || !optionId) throw new Error(`seed T0.3: ไม่มีสินค้า/ตัวเลือก ${slug} จาก seed ของ T0.2`);
    const hasDuration = sp.options.find((o) => o.active)?.durationMin ?? sp.options.find((o) => o.active)?.nights;
    if (!hasDuration) throw new Error(`seed T0.3: ตัวเลือก ${slug} ในฟิกซ์เจอร์ T0.2 ไม่มีระยะเวลา`);
    prods[slug] = { id: ids.productId, optionId };
  }
  const ctx = { tenantId, actorUserId: owner.userId };
  const opts = { now: new Date(TRIPS_AS_OF) };

  // 1) ทรัพยากร (จับคู่ด้วย ชนิด + ชื่อ)
  const resList = mustOk(await tripsMod.listResources(ctx, { unitId, includeInactive: true }), "listResources").items;
  const resourceIds: Record<string, string> = {};
  for (const r of TRIPS_SEED_RESOURCES) {
    const cur = resList.find((x) => x.kind === r.kind && x.name === r.name);
    if (!cur) {
      bump(created, "tripResource");
      resourceIds[r.key] = mustOk(await tripsMod.createResource(ctx, { unitId, kind: r.kind, name: r.name, seats: r.seats }), `createResource ${r.name}`).id;
      continue;
    }
    resourceIds[r.key] = cur.id;
    if (cur.seats !== r.seats) {
      bump(updated, "tripResource");
      mustOk(await tripsMod.updateResource(ctx, { unitId, resourceId: cur.id, seats: r.seats }), `updateResource ${r.name}`);
    }
    if (!cur.active) {
      bump(updated, "tripResourceActive");
      mustOk(await tripsMod.setResourceActive(ctx, { unitId, resourceId: cur.id, active: true }, opts), `setResourceActive ${r.name}`);
    }
  }

  // 2) ค่าตั้ง (จอ 17): T6 ชั้น UNIT หน้าร้าน 0 วัน 07:00 · T7 ชั้น PRODUCT ขั้นต่ำ 8/10/4 (เวลาตัดสินตามแม่แบบ)
  const actor = { role: owner.role, unitAccess: [...owner.unitAccess], permissions: { ...owner.permissions }, userId: owner.userId };
  const changes: { key: string; scope: string; scopeId: string; value: unknown }[] = [];
  const t6 = asObj((await settingsMod.resolveSetting({ tenantId }, SEED_T6, { unitId })).value);
  const t6Want = { ...t6, perChannel: { ...asObj(t6.perChannel), COUNTER: { ...TRIPS_SEED_COUNTER_CUTOFF } } };
  if (canon(t6) !== canon(t6Want)) changes.push({ key: SEED_T6, scope: "UNIT", scopeId: unitId, value: t6Want });
  for (const s of TRIPS_SEED_SCHEDULES) {
    const productId = prods[s.slug].id;
    const t7 = asObj((await settingsMod.resolveSetting({ tenantId }, SEED_T7, { unitId, productId })).value);
    if (t7.minPax !== s.minPax) changes.push({ key: SEED_T7, scope: "PRODUCT", scopeId: productId, value: { ...t7, minPax: s.minPax } });
  }
  if (changes.length) {
    bump(updated, "tripSettings", changes.length);
    const r = await settingsMod.setSettings(actor, { tenantId }, changes, { ackLegalWarn: true });
    if (!r.ok) throw new Error(`seed T0.3 setSettings: ${JSON.stringify(r)}`);
  }

  // 4) กฎ DAILY + materialize (สัปดาห์ 11–17)
  const departureIds: Record<string, string> = {};
  for (const s of TRIPS_SEED_SCHEDULES) {
    const pr = prods[s.slug];
    const want = {
      rule: { kind: "DAILY" as const },
      exceptions: s.skip.map((date) => ({ date, action: "SKIP" as const })),
      departTimeMin: s.departTimeMin,
      capacity: s.capacity,
      minPax: null,
      resourceIds: s.resources.map((k) => resourceIds[k]),
      dateFrom: s.dateFrom,
      dateTo: s.dateTo,
    };
    const scheds = mustOk(await tripsMod.listSchedules(ctx, { unitId, productId: pr.id }), "listSchedules").items;
    let sched = scheds.find((x) => x.optionId === pr.optionId);
    if (!sched) {
      bump(created, "tripSchedule");
      const id = mustOk(await tripsMod.createSchedule(ctx, { unitId, productId: pr.id, optionId: pr.optionId, ...want }), `createSchedule ${s.slug}`).id;
      sched = mustOk(await tripsMod.listSchedules(ctx, { unitId, productId: pr.id }), "listSchedules").items.find((x) => x.id === id);
    } else {
      const cur = { rule: sched.rule, exceptions: sched.exceptions, departTimeMin: sched.departTimeMin, capacity: sched.capacity, minPax: sched.minPax, resourceIds: sched.resourceIds, dateFrom: sched.dateFrom, dateTo: sched.dateTo };
      if (canon(cur) !== canon(want)) {
        bump(updated, "tripSchedule");
        mustOk(await tripsMod.updateSchedule(ctx, { unitId, scheduleId: sched.id, ...want }, opts), `updateSchedule ${s.slug}`);
      }
      if (sched.paused) {
        bump(updated, "tripScheduleResume");
        mustOk(await tripsMod.resumeSchedule(ctx, { unitId, scheduleId: sched.id }, opts), `resumeSchedule ${s.slug}`);
      }
    }
    if (!sched) throw new Error(`seed T0.3: อ่านกฎ ${s.slug} กลับไม่ได้`);
    const week = CALENDAR_WEEK_1111.rows[s.key];
    const list = async () => mustOk(await tripsMod.listDepartures(ctx, { unitId, from: s.dateFrom, to: s.dateTo, productId: pr.id }, opts), "listDepartures").items.filter((d) => d.scheduleId === sched?.id);
    let deps = await list();
    if (week.some((c) => !deps.some((d) => d.localDate === c.date))) {
      const r = mustOk(await tripsMod.materializeSchedule(ctx, { unitId, scheduleId: sched.id }, { now: new Date(TRIPS_SEED_MATERIALIZE_AT) }), `materializeSchedule ${s.slug}`);
      bump(created, "tripDeparture", r.created.length);
      if (r.conflicts.length) throw new Error(`seed T0.3 materialize ${s.slug}: ทรัพยากรชน ${JSON.stringify(r.conflicts)}`);
      deps = await list();
    }
    // 5) สถานะตามจอ 11 (ตัวนับทุกรอบ = 0)
    for (const c of week) {
      const d = deps.find((x) => x.localDate === c.date);
      if (!d) throw new Error(`seed T0.3: ไม่มีรอบ ${s.key} ${c.date} หลัง materialize`);
      departureIds[`${s.key}:${c.date}`] = d.id;
      const target = seedStatusOf(c.status);
      if (d.status === target) continue;
      bump(updated, "tripDepartureStatus");
      if (target === "CANCELLED") mustOk(await tripsMod.cancelDeparture(ctx, { unitId, departureId: d.id, reason: TRIPS_SEED_CANCEL_REASON }, opts), `cancelDeparture ${s.key} ${c.date}`);
      else mustOk(await tripsMod.setDepartureStatus(ctx, { unitId, departureId: d.id, status: target }, opts), `setDepartureStatus ${s.key} ${c.date} → ${target}`);
    }
  }

  // 6) สิมิลัน: รอบเดี่ยว (ไม่มีกฎซ้ำ)
  const sim = prods[TRIPS_SEED_SIMILAN.slug];
  const simDeps = mustOk(await tripsMod.listDepartures(ctx, { unitId, from: TRIPS_SEED_SIMILAN.localDate, to: TRIPS_SEED_SIMILAN.localDate, productId: sim.id }, opts), "listDepartures similan").items;
  if (simDeps.length) departureIds[`similan:${TRIPS_SEED_SIMILAN.localDate}`] = simDeps[0].id;
  else {
    bump(created, "tripDeparture");
    departureIds[`similan:${TRIPS_SEED_SIMILAN.localDate}`] = mustOk(
      await tripsMod.createDeparture(
        ctx,
        { unitId, productId: sim.id, optionId: sim.optionId, localDate: TRIPS_SEED_SIMILAN.localDate, departTimeMin: TRIPS_SEED_SIMILAN.departTimeMin, durationMin: TRIPS_SEED_SIMILAN.durationMin, capacity: TRIPS_SEED_SIMILAN.capacity },
        opts,
      ),
      "createDeparture similan",
    ).id;
  }
  return { departureIds, resourceIds };
}
const tripsDepartures = await ensureTripsDepartures();
console.log(`T0.3: รอบ ${Object.keys(tripsDepartures.departureIds).length} · ทรัพยากร ${Object.keys(tripsDepartures.resourceIds).length}`);
// ── /T0.3 departures ──

// ── T0.5 pricing ──
// TRIPS T0.5 ▸ ราคาราชา (จอ 16 · ผ่านบริการราคา `@/lib/modules/trips` · now = TRIPS_AS_OF · รันซ้ำ = อ่านเทียบ ไม่เขียน) ◂
//   ราคาปลีกผู้ใหญ่ 3,500 · 3 ฤดูกาล + ราคาผู้ใหญ่ต่อฤดู · รอบ 31 ธ.ค. (createDeparture ของ T0.3) + ราคารอบผู้ใหญ่ 4,500
//   ไม่ตั้งราคาเด็ก (คิด 70% จาก T28 ตอน quote) · ไม่มีโค้ดส่วนลด (ไม่มีภาพใดแสดงโค้ดจริง)
{
  const unitId = D.units.trips.id;
  const racha = tripProducts["racha-yai-day-trip"];
  const adultPt = racha?.paxTypes.ADULT;
  const joinOpt = racha?.options["ร่วมกลุ่ม"];
  if (!racha || !adultPt || !joinOpt) throw new Error("seed T0.5: ไม่พบสินค้าราชา/ประเภทผู้ใหญ่/ตัวเลือกร่วมกลุ่ม (seed ของ T0.2 ยังไม่ลง)");
  const sctx = { tenantId: D.tenant.id, unitId, channel: "COUNTER" as const, actor: { kind: "STAFF" as const, userId: diveOwner.userId }, now: new Date(TRIPS_AS_OF), locale: "th" as const };
  type SR<T> = { ok: true; value: T } | { ok: false; code: string; messageTh: string };
  const ok = <T,>(r: SR<T>, what: string): T => {
    if (!r.ok) throw new Error(`seed T0.5 ${what}: ${r.code} ${r.messageTh}`);
    return r.value;
  };
  const prices = async () => ok(await trips.listPrices(sctx, { productId: racha.productId }), "listPrices");
  const ensurePrice = async (want: { seasonId?: string; departureId?: string; amountMinor: number }, what: string) => {
    const cur = (await prices()).find((p) => p.paxTypeId === adultPt && p.optionId === null && p.seasonId === (want.seasonId ?? null) && p.departureId === (want.departureId ?? null) && p.weekdayMask === null && p.bookFrom === null && p.travelFrom === null);
    if (cur && cur.amountMinor === want.amountMinor && cur.currency === "THB") return;
    bump(cur ? updated : created, "tripPrice");
    ok(await trips.setPrice(sctx, { productId: racha.productId, paxTypeId: adultPt, currency: "THB", amountMinor: want.amountMinor, ...(want.seasonId ? { seasonId: want.seasonId } : {}), ...(want.departureId ? { departureId: want.departureId } : {}) }), `setPrice ${what}`);
  };
  await ensurePrice({ amountMinor: PRODUCT_RACHA.adultSatang }, "ปลีก");
  for (const s of RACHA_SEASONS) {
    const list = ok(await trips.listSeasons(sctx, { includeArchived: false }), "listSeasons");
    let row = list.find((x) => x.name === s.name && x.dateStart === s.from && x.dateEnd === s.to);
    if (row && row.priority !== s.priority) {
      bump(updated, "tripSeason");
      ok(await trips.saveSeason(sctx, { id: row.id, name: s.name, dateStart: s.from, dateEnd: s.to, priority: s.priority }), `saveSeason ${s.key}`);
    }
    if (!row) {
      bump(created, "tripSeason");
      const id = ok(await trips.saveSeason(sctx, { name: s.name, dateStart: s.from, dateEnd: s.to, priority: s.priority }), `saveSeason ${s.key}`).id;
      row = { id, name: s.name, dateStart: s.from, dateEnd: s.to, priority: s.priority, status: "ACTIVE" };
    }
    await ensurePrice({ seasonId: row.id, amountMinor: s.adultSatang }, `ฤดู ${s.key}`);
  }
  // รอบราชา 31 ธ.ค. — ผ่านบริการรอบของ T0.3 (`createDeparture`) · มีอยู่แล้ว (รันซ้ำ) ⇒ ใช้ตัวนั้น ไม่เขียน
  const d31 = RACHA_DEPARTURE_PRICE_1231;
  const depCtx = { tenantId: D.tenant.id, actorUserId: diveOwner.userId };
  const depOpts = { now: new Date(TRIPS_AS_OF) };
  const findDep = async () => {
    const r = await trips.listDepartures(depCtx, { unitId, from: d31.date, to: d31.date, productId: racha.productId }, depOpts);
    if (!r.ok) throw new Error(`seed T0.5 listDepartures 31 ธ.ค.: ${JSON.stringify(r)}`);
    return r.items[0] ?? null;
  };
  let dep = await findDep();
  if (!dep) {
    bump(created, "tripDeparture");
    const hhmm = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const r = await trips.createDeparture(
      depCtx,
      { unitId, productId: racha.productId, optionId: joinOpt, localDate: d31.date, departTimeMin: hhmm(PRODUCT_RACHA.time.start), durationMin: hhmm(PRODUCT_RACHA.time.end) - hhmm(PRODUCT_RACHA.time.start), capacity: PRODUCT_RACHA.capacity, minPax: PRODUCT_RACHA.minPax },
      depOpts,
    );
    if (!r.ok) throw new Error(`seed T0.5 createDeparture 31 ธ.ค.: ${JSON.stringify(r)}`);
    dep = await findDep();
    if (!dep) throw new Error("seed T0.5: สร้างรอบ 31 ธ.ค. แล้วอ่านไม่เจอ");
  }
  await ensurePrice({ departureId: dep.id, amountMinor: d31.adultSatang }, "รอบ 31 ธ.ค.");
}
// ── /T0.5 pricing ──

// ── T1.1 screens ──
// TRIPS T1.1 ▸ ส่วนขยาย seed ของจอ 16/17 (ใบสั่ง T1.1 §10) — ผ่านบริการเท่านั้น (createPickupZone/updatePickupZone/setPickupZoneActive/reorderPickupZones ·
//   listPrices/setPrice · resolveSetting/setSettings) ด้วยเจ้าของร้าน · อ่านเทียบก่อน ต่างเท่านั้นถึงเขียน · ไม่ลบอะไร ◂
{
  const tenantId = D.tenant.id;
  const unitId = D.units.trips.id;
  const ctx = { tenantId, actorUserId: diveOwner.userId };
  type R1 = { ok: boolean; code?: string; message?: string; messageTh?: string };
  const okT = <T extends R1>(r: T, what: string): T => {
    if (!r.ok) throw new Error(`seed T1.1 ${what}: ${r.code ?? ""} ${r.message ?? r.messageTh ?? ""}`);
    return r;
  };
  // 1) โซนรับส่ง 3 โซน (จับคู่ด้วยชื่อไทย) + ลำดับตามฟิกซ์เจอร์
  const listAll = async () => {
    const r = await trips.listPickupZones(ctx, { unitId, includeInactive: true });
    if (!r.ok) throw new Error(`seed T1.1 listPickupZones: ${r.code} ${r.message}`);
    return r.items;
  };
  let zones = await listAll();
  for (const want of TRIPS_SEED_PICKUP_ZONES) {
    const cur = zones.find((z) => z.name.th === want.name.th);
    if (!cur) {
      bump(created, "tripPickupZone");
      okT(await trips.createPickupZone(ctx, { unitId, ...want }), `createPickupZone ${want.name.th}`);
      continue;
    }
    const d = diff({ kind: cur.kind, name: cur.name, areas: cur.areas, pickupOffsetMin: cur.pickupOffsetMin, windowMin: cur.windowMin, surchargeSatang: cur.surchargeSatang }, { ...want });
    if (has(d)) {
      bump(updated, "tripPickupZone");
      okT(await trips.updatePickupZone(ctx, { unitId, zoneId: cur.id, ...want }), `updatePickupZone ${want.name.th}`);
    }
    if (!cur.active) {
      bump(updated, "tripPickupZoneActive");
      okT(await trips.setPickupZoneActive(ctx, { unitId, zoneId: cur.id, active: true }), `setPickupZoneActive ${want.name.th}`);
    }
  }
  zones = await listAll();
  const wantOrder = TRIPS_SEED_PICKUP_ZONES.map((w) => zones.find((z) => z.name.th === w.name.th)?.id ?? "");
  const curOrder = zones.map((z) => z.id);
  if (canon(curOrder.slice(0, wantOrder.length)) !== canon(wantOrder) || zones.some((z, i) => z.sortOrder !== i)) {
    bump(updated, "tripPickupZoneOrder");
    okT(await trips.reorderPickupZones(ctx, { unitId, ids: [...wantOrder, ...curOrder.filter((id) => !wantOrder.includes(id))] }), "reorderPickupZones");
  }
  // 2) ราคาปลีกทารกราชา = 0 (ไม่แตะราคาเด็ก)
  const racha = tripProducts["racha-yai-day-trip"];
  const infantPt = racha?.paxTypes.INFANT;
  if (!racha || !infantPt) throw new Error("seed T1.1: ไม่พบสินค้าราชา/ประเภททารก (seed ของ T0.2 ยังไม่ลง)");
  const sctx = { tenantId, unitId, channel: "COUNTER" as const, actor: { kind: "STAFF" as const, userId: diveOwner.userId }, now: new Date(TRIPS_AS_OF), locale: "th" as const };
  const pl = await trips.listPrices(sctx, { productId: racha.productId });
  if (!pl.ok) throw new Error(`seed T1.1 listPrices: ${pl.code} ${pl.messageTh}`);
  const inf = pl.value.find((p) => p.paxTypeId === infantPt && p.optionId === null && p.seasonId === null && p.departureId === null && p.weekdayMask === null && p.bookFrom === null && p.travelFrom === null);
  if (!inf || inf.amountMinor !== TRIPS_SEED_RACHA_INFANT_SATANG || inf.currency !== "THB") {
    bump(inf ? updated : created, "tripPrice");
    okT(await trips.setPrice(sctx, { productId: racha.productId, paxTypeId: infantPt, currency: "THB", amountMinor: TRIPS_SEED_RACHA_INFANT_SATANG }), "setPrice ทารกราชา");
  }
  // 3) ค่าตั้งชั้นหน่วย (จอ 17 "ปรับแล้ว"): ตารางค่าอุทยาน + อัตราของร้าน 2 แถว · ข้อความยืนยันการจอง
  // 4) ชั้นสินค้าสิมิลัน: มัดจำ 30 · ที่เหลือ 60 วันก่อน · เตือน [7, 1]
  const actor = { role: diveOwner.role, unitAccess: [...diveOwner.unitAccess], permissions: { ...diveOwner.permissions }, userId: diveOwner.userId };
  const changes: { key: string; scope: string; scopeId: string; value: unknown }[] = [];
  const want = async (key: string, scope: "UNIT" | "PRODUCT", scopeId: string, make: (cur: unknown) => unknown) => {
    const refs = scope === "UNIT" ? { unitId } : { unitId, productId: scopeId };
    const r = await settings.resolveSetting({ tenantId }, key, refs);
    const value = make(r.value);
    if (r.source !== scope || canon(r.value) !== canon(value)) changes.push({ key, scope, scopeId: scope === "UNIT" ? unitId : scopeId, value });
  };
  await want("trips.parkFee.table", "UNIT", unitId, (cur) => ({ ...(cur && typeof cur === "object" ? cur : {}), shopRates: TRIPS_SEED_SHOP_PARK_RATES.map((x) => ({ ...x })) }));
  await want("trips.msg.confirmation", "UNIT", unitId, () => ({ ...TRIPS_SEED_CONFIRMATION }));
  await want("trips.public.bookingEnabled", "UNIT", unitId, () => true); // TRIPS W1.2 ▸ มติ R17: ร้าน seed เปิดปุ่มจองออนไลน์ (ฉากภาพ w1.2 / w1.2-flow) ◂
  const similan = tripProducts["similan-4-nights"];
  if (!similan) throw new Error("seed T1.1: ไม่พบสินค้าสิมิลัน");
  await want("trips.pay.depositPct", "PRODUCT", similan.productId, () => TRIPS_SEED_SIMILAN_PAY.depositPct);
  await want("trips.pay.balanceDueDaysBefore", "PRODUCT", similan.productId, () => TRIPS_SEED_SIMILAN_PAY.balanceDueDaysBefore);
  await want("trips.pay.reminderDaysBefore", "PRODUCT", similan.productId, () => [...TRIPS_SEED_SIMILAN_PAY.reminderDaysBefore]);
  if (changes.length) {
    bump(updated, "tripSettingsT11", changes.length);
    const r = await settings.setSettings(actor, { tenantId }, changes, { ackLegalWarn: true });
    if (!r.ok) throw new Error(`seed T1.1 setSettings: ${JSON.stringify(r)}`);
  }
  // TRIPS W1.2 ▸ มติ W6: ผู้รับเงินพร้อมเพย์ทดสอบของร้าน seed — ไม่มีแถว/ไม่มีเลขผู้รับ ⇒ เขียน · มีเลขอยู่แล้ว ⇒ ไม่แตะ (รอบสองไม่เขียน) ◂
  const pp = await prisma.paymentProfile.findUnique({ where: { tenantId } });
  if (!pp) {
    bump(created, "paymentProfile");
    await prisma.paymentProfile.create({ data: { tenantId, ...TRIPS_SEED_PAYMENT_PROFILE } });
  } else if (!pp.promptpayId) {
    bump(updated, "paymentProfile");
    await prisma.paymentProfile.update({ where: { tenantId }, data: { ...TRIPS_SEED_PAYMENT_PROFILE } });
  }
  console.log(`T1.1: โซนรับส่ง ${TRIPS_SEED_PICKUP_ZONES.length} · ค่าตั้ง ${changes.length ? `เขียน ${changes.length}` : "ตรงแล้ว"}`);
}
// ── /T1.1 screens ──
// ── T0.6 booking ──
// TRIPS T0.6 ▸ การจองตรง 3 รายการของรอบราชา ส. 14 พ.ย. (จอ 18 · fixture DEPARTURE_RACHA_1114 · ไม่รวมเอเจนซี่ = A1.x) ◂
//   ผ่าน bookTripsNow ของ facade (STAFF เจ้าของ · COUNTER · PAY_LATER ⇒ CONFIRMED · now = TRIPS_AS_OF) · ผู้จอง = Party ของฟิกซ์เจอร์ (ชื่อตรงกัน)
//   คีย์ seed-tr-<เลขท้าย> · รันซ้ำ: ตะกร้าของคีย์นี้ CHECKED_OUT แล้ว ⇒ ไม่เรียก ไม่เขียน · เลขจองจริงมาจาก SellCounter (ไม่ตั้งให้ตรงภาพ) · ไม่ seed hold
{
  const unitId = D.units.trips.id;
  const racha = tripProducts["racha-yai-day-trip"];
  const depId = tripsDepartures.departureIds[`racha:${DEPARTURE_RACHA_1114.date}`];
  const adultPt = racha?.paxTypes.ADULT;
  const childPt = racha?.paxTypes.CHILD;
  const camera = racha?.extras.EQUIPMENT;
  const joinOpt = racha?.options["ร่วมกลุ่ม"];
  if (!racha || !depId || !adultPt || !childPt || !camera || !joinOpt) throw new Error("seed T0.6: ไม่พบสินค้าราชา/รอบ 14 พ.ย./ประเภทคน/กล้อง (seed T0.2/T0.3 ยังไม่ลง)");
  const sctx = { tenantId: D.tenant.id, unitId, channel: "COUNTER" as const, actor: { kind: "STAFF" as const, userId: diveOwner.userId }, now: new Date(TRIPS_AS_OF), locale: "th" as const };
  for (const bk of DEPARTURE_RACHA_1114.bookings.filter((b) => b.agency === null)) {
    const key = `seed-tr-${bk.ref.slice(-4)}`;
    // คีย์ตะกร้า = st:<ผู้ใช้>:<คีย์>@<หน่วย> (มติ R12) · รุ่นก่อน r1 ไม่มี @<หน่วย> — ยอมรับทั้งสองรูปเพื่อให้ seed รอบสองไม่เขียน
    const done = await prisma.sellBasket.findFirst({ where: { tenantId: D.tenant.id, idempotencyKey: { in: [`st:${diveOwner.userId}:${key}@${unitId}`, `st:${diveOwner.userId}:${key}`] } }, select: { status: true } });
    if (done?.status === "CHECKED_OUT") continue;
    const party = DIVE_PARTIES.find((x) => x.name === bk.customer);
    if (!party) throw new Error(`seed T0.6: ไม่มี Party ของ ${bk.ref}`);
    const line = {
      productKind: "TRIP" as const,
      unitId,
      productId: racha.productId,
      slotId: depId,
      optionId: joinOpt,
      pax: [{ paxTypeId: adultPt, qty: bk.adults }, ...(bk.children > 0 ? [{ paxTypeId: childPt, qty: bk.children }] : [])],
      extras: bk.ref === BOOKING_TR_0142.ref ? [{ extraId: camera, qty: 1 }] : [],
    };
    const q = await trips.quoteTrips(sctx, { lines: [line] });
    if (!q.ok) throw new Error(`seed T0.6 quote ${bk.ref}: ${q.code} ${q.messageTh}`);
    const r = await trips.bookTripsNow(
      sctx,
      { quote: { lines: [line] }, quoteId: q.value.quoteId, quoteExpiresAt: q.value.expiresAt, idempotencyKey: key, booker: { name: bk.customer, partyId: party.id }, pay: { method: "PAY_LATER" } },
      {},
    );
    if (!r.ok) throw new Error(`seed T0.6 bookTripsNow ${bk.ref}: ${r.code} ${r.messageTh} ${JSON.stringify(r.details ?? {})}`);
    bump(created, "tripBooking");
  }
}
// ── /T0.6 booking ──
// ── T1.4b runs ──
const runsExpected: Record<string, unknown> = {};
// TRIPS T1.4b ▸ ตัวอย่าง ก ของใบ ในร้าน seed แยก SHOP_RUNS (มติผู้คุมรอบ 4 · รูปแบบ SHOP_KATA): ร้าน · หน่วย TRIPS · เจ้าของ · ผู้จอง 3 · แม่แบบร้านดำน้ำ ·
//   สินค้าราชา (ร่วมกลุ่ม · ราคาผู้ใหญ่) · โซนในเขต + มาเอง · รถตู้ 1 · รอบ 5 ธ.ค. · การจองตรง 3 (โซนเก็บบนการจอง) · แผนผ่าน saveVehiclePlan ◂
//   ทุกขั้นผ่าน facade ด้วยเจ้าของร้าน · รันซ้ำ: อ่านเทียบก่อน · การจองหาด้วยผู้จอง (id ตายตัว) + รอบ (ไม่พึ่งรูปคีย์ตะกร้า · NIT-5) · แผน = คีย์เดิมเนื้อเดิม ⇒ replayed (ไม่เขียน) · มีคนแก้แล้ว (STALE) ⇒ ไม่ทับ
//   ร้าน seed ร่วม andaman-dive ไม่ถูกแตะ (แถวที่ seed รอบก่อนเคยเพิ่มไว้ลบด้วย scripts/unseed-trips-t14b-andaman.mts)
{
  const S = SHOP_RUNS;
  const R = S.runs;
  const unitId = S.units.trips.id;
  await ensureTenant(S.tenant);
  await ensureUnit(S.tenant.id, S.units.trips);
  for (const u of S.users) await ensureUser(S.tenant.id, u);
  await ensureParties(S.tenant.id, S.parties);
  const owner = S.users[0];
  await ensureTripsTemplate(S.tenant.id, unitId, owner, D.template);
  const ctx = { tenantId: S.tenant.id, actorUserId: owner.userId };
  const opts = { now: new Date(TRIPS_AS_OF) };
  const sctx = { tenantId: S.tenant.id, unitId, channel: "COUNTER" as const, actor: { kind: "STAFF" as const, userId: owner.userId }, now: new Date(TRIPS_AS_OF), locale: "th" as const };
  // 1) สินค้า (รูปเดียวกับราชาของร้าน seed ร่วม · ตัวเลือกร่วมกลุ่มอย่างเดียว · ไม่มีรายการเสริม)
  const base = TRIPS_SEED_PRODUCTS.find((x) => x.key === "racha");
  if (!base) throw new Error("seed T1.4b: ไม่มีสินค้าราชาในฟิกซ์เจอร์");
  const [sh, sm] = S.product.start.split(":").map(Number);
  const [eh, em] = S.product.end.split(":").map(Number);
  const sp: SeedProduct = {
    ...base,
    slug: S.product.slug,
    title: S.product.title,
    meeting: S.product.meeting,
    options: [{ name: S.product.option, durationMin: eh * 60 + em - (sh * 60 + sm), nights: null, active: true }],
    extras: [],
  };
  const productId = await ensureTripProduct(ctx, unitId, sp);
  const pr = await trips.getProductBySlug(ctx, { unitId, slug: sp.slug });
  if (!pr.ok) throw new Error(`seed T1.4b getProductBySlug: ${pr.code}`);
  const adultPt = pr.product.paxTypes.find((x) => x.code === "ADULT")?.id;
  const childPt = pr.product.paxTypes.find((x) => x.code === "CHILD")?.id;
  const joinOpt = pr.product.options.find((o) => o.name.th === S.product.option.th)?.id;
  if (!adultPt || !childPt || !joinOpt) throw new Error("seed T1.4b: สินค้าไม่มีประเภทผู้ใหญ่/เด็ก/ตัวเลือกร่วมกลุ่ม");
  // 2) ราคาปลีกผู้ใหญ่ (เด็กคิดจากค่าตั้งของแม่แบบตอน quote)
  const pl = await trips.listPrices(sctx, { productId });
  if (!pl.ok) throw new Error(`seed T1.4b listPrices: ${pl.code} ${pl.messageTh}`);
  const adultPrice = pl.value.find((p) => p.paxTypeId === adultPt && p.optionId === null && p.seasonId === null && p.departureId === null && p.weekdayMask === null && p.bookFrom === null && p.travelFrom === null);
  if (!adultPrice || adultPrice.amountMinor !== S.product.adultSatang || adultPrice.currency !== "THB") {
    bump(adultPrice ? updated : created, "tripPrice");
    const r = await trips.setPrice(sctx, { productId, paxTypeId: adultPt, currency: "THB", amountMinor: S.product.adultSatang });
    if (!r.ok) throw new Error(`seed T1.4b setPrice: ${r.code} ${r.messageTh}`);
  }
  // 3) โซนรับส่ง (จับคู่ด้วยชื่อไทย)
  const zl = await trips.listPickupZones(ctx, { unitId, includeInactive: true });
  if (!zl.ok) throw new Error(`seed T1.4b listPickupZones: ${zl.code}`);
  for (const want of S.zones) {
    const cur = zl.items.find((z) => z.name.th === want.name.th);
    if (!cur) {
      bump(created, "tripPickupZone");
      const r = await trips.createPickupZone(ctx, { unitId, ...want });
      if (!r.ok) throw new Error(`seed T1.4b createPickupZone ${want.name.th}: ${r.code} ${r.message}`);
    } else if (!cur.active) {
      bump(updated, "tripPickupZoneActive");
      const r = await trips.setPickupZoneActive(ctx, { unitId, zoneId: cur.id, active: true });
      if (!r.ok) throw new Error(`seed T1.4b setPickupZoneActive ${want.name.th}: ${r.code}`);
    }
  }
  const zones = await trips.listPickupZones(ctx, { unitId });
  if (!zones.ok) throw new Error(`seed T1.4b listPickupZones: ${zones.code}`);
  const zoneId = (th: string) => zones.items.find((z) => z.name.th === th && z.active)?.id;
  // 4) รถตู้ 1 คัน (ไม่ตั้งที่นั่ง — OQ-B7)
  const rl = await trips.listResources(ctx, { unitId, includeInactive: true });
  if (!rl.ok) throw new Error(`seed T1.4b listResources: ${rl.code}`);
  const van = rl.items.find((x) => x.kind === S.van.kind && x.name === S.van.name);
  let vanId = van?.id;
  if (!van) {
    bump(created, "tripResource");
    const r = await trips.createResource(ctx, { unitId, kind: S.van.kind, name: S.van.name, seats: S.van.seats });
    if (!r.ok) throw new Error(`seed T1.4b createResource: ${r.code} ${r.message}`);
    vanId = r.id;
  } else if (!van.active) {
    bump(updated, "tripResourceActive");
    const r = await trips.setResourceActive(ctx, { unitId, resourceId: van.id, active: true }, opts);
    if (!r.ok) throw new Error(`seed T1.4b setResourceActive: ${r.code}`);
  }
  if (!vanId) throw new Error("seed T1.4b: ไม่มีรถตู้");
  // 5) รอบราชา 5 ธ.ค.
  const found = await trips.listDepartures(ctx, { unitId, from: R.date, to: R.date, productId }, opts);
  if (!found.ok) throw new Error(`seed T1.4b listDepartures: ${found.code}`);
  let depId = found.items.find((d) => d.optionId === joinOpt)?.id;
  if (!depId) {
    const c = await trips.createDeparture(ctx, { unitId, productId, optionId: joinOpt, localDate: R.date, departTimeMin: sh * 60 + sm, capacity: S.product.capacity }, opts);
    if (!c.ok) throw new Error(`seed T1.4b createDeparture: ${c.code} ${c.message}`);
    depId = c.id;
    bump(created, "tripDeparture");
  }
  // 6) การจองตรง 3 รายการ (COUNTER · PAY_LATER · โซนที่เลือกเก็บบนการจอง)
  const bookingIds: Record<string, string> = {};
  for (const bk of R.bookings) {
    const findBooking = async () =>
      (await prisma.tripBooking.findFirst({ where: { tenantId: S.tenant.id, unitId, departureId: depId, bookerPartyId: bk.partyId }, orderBy: { createdAt: "asc" }, select: { id: true } }))?.id ?? null;
    let id = await findBooking();
    if (!id) {
      const zone = zoneId(bk.zone);
      if (!zone) throw new Error(`seed T1.4b: ไม่มีโซน ${bk.zone}`);
      const line = {
        productKind: "TRIP" as const,
        unitId,
        productId,
        slotId: depId,
        optionId: joinOpt,
        pax: [{ paxTypeId: adultPt, qty: bk.adults }, ...(bk.children > 0 ? [{ paxTypeId: childPt, qty: bk.children }] : [])],
        extras: [],
        pickupZoneId: zone,
      };
      const q = await trips.quoteTrips(sctx, { lines: [line] });
      if (!q.ok) throw new Error(`seed T1.4b quote ${bk.key}: ${q.code} ${q.messageTh}`);
      const r = await trips.bookTripsNow(
        sctx,
        { quote: { lines: [line] }, quoteId: q.value.quoteId, quoteExpiresAt: q.value.expiresAt, idempotencyKey: `seed-t14b-${bk.key}`, booker: { name: bk.customer, partyId: bk.partyId }, pay: { method: "PAY_LATER" } },
        {},
      );
      if (!r.ok) throw new Error(`seed T1.4b bookTripsNow ${bk.key}: ${r.code} ${r.messageTh} ${JSON.stringify(r.details ?? {})}`);
      bump(created, "tripBooking");
      id = await findBooking();
    }
    if (!id) throw new Error(`seed T1.4b: หาการจอง ${bk.key} ไม่พบหลังจอง`);
    bookingIds[bk.key] = id;
  }
  // 7) แผนรถ (คีย์คงที่ · expectedVersion 0)
  const plan = await trips.saveVehiclePlan(
    ctx,
    {
      unitId,
      departureId: depId,
      expectedVersion: 0,
      idempotencyKey: R.idempotencyKey,
      runs: [{ resourceId: vanId, driverName: R.driverName, endPlace: R.endPlace, endTime: R.endTime, stops: [{ bookingId: bookingIds[R.stop.booking], place: R.stop.place, note: R.stop.note, time: R.stop.time }] }],
      self: R.self.bookings.map((k) => ({ bookingId: bookingIds[k], place: R.self.place, note: null, time: R.self.time })),
    },
    opts,
  );
  if (plan.ok && !plan.replayed) bump(created, "tripPickupPlan");
  else if (!plan.ok && plan.code !== "STALE") throw new Error(`seed T1.4b saveVehiclePlan: ${plan.code} ${plan.reason ?? ""} ${plan.message}`);
  console.log(`T1.4b: ร้าน ${S.tenant.slug} · รอบ ${R.date} · แผนรถ ${plan.ok ? (plan.replayed ? "มีแล้ว (replayed)" : `v${plan.version}`) : "มีคนแก้แล้ว (ไม่ทับ)"}`);
  Object.assign(runsExpected, { tenantId: S.tenant.id, slug: S.tenant.slug, unitId, departureId: depId, productId, vanId, bookingIds, userIds: Object.fromEntries(S.users.map((u) => [u.key, u.userId])) });
}
// ── /T1.4b runs ──

// ── T1.9 setup ── ร้านดำน้ำกะตะ (ใบ T1.9 §8.4 · ค่าใน trips-fixture SHOP_KATA): ร้าน · หน่วย TRIPS 2 · ผู้ใช้ 5 บทบาท
//   หน่วย setup ว่าง (ไม่ใช้แม่แบบ · ไม่มีสินค้า) · หน่วย legacy มีสินค้า DRAFT 1 ตัว ผ่าน facade trips (เจ้าของร้าน) · รันซ้ำ = อ่านเทียบ ไม่เขียน
const K = SHOP_KATA;
await ensureTenant(K.tenant);
for (const u of [K.units.setup, K.units.legacy]) await ensureUnit(K.tenant.id, u);
for (const u of K.users) await ensureUser(K.tenant.id, u);
const kataCtx = { tenantId: K.tenant.id, actorUserId: K.users[0].userId };
const kataLegacy = await trips.getProductBySlug(kataCtx, { unitId: K.units.legacy.id, slug: K.legacyProduct.slug });
if (!kataLegacy.ok && kataLegacy.code !== "NOT_FOUND") throw new Error(`kata getProductBySlug: ${kataLegacy.code} ${kataLegacy.message}`);
if (!kataLegacy.ok) {
  bump(created, "tripProduct");
  must(await trips.createProduct(kataCtx, { unitId: K.units.legacy.id, productType: "TOUR", slug: K.legacyProduct.slug, title: K.legacyProduct.title }), "kata legacy product");
}
// ── /T1.9 setup ──

// ── L1.1 liveaboard ──
// TRIPS L1.1 ▸ เรือ "MV อันดามัน เอ็กซ์พลอเรอร์" + ผัง v2 (PUBLISHED) / v3 (DRAFT) ในหน่วย TRIPS ของอันดามันไดฟ์ (ค่าใน trips-fixture LIVEABOARD_SEED · OC-5) ◂
//   ใบ L1.1 ไม่มีบริการเรือ (L1.2) ⇒ เขียนตรงตารางผังด้วย prisma · ตรวจแผนด้วย validatePlan ก่อนเขียน · สร้างแบบ DRAFT → ลูก → UPDATE เป็น PUBLISHED (V1)
//   รันซ้ำ: อ่านทั้งต้นไม้มาเทียบ (ไม่นับเวลา) — ตรงแล้วไม่เขียน · ต่าง ⇒ ผังที่เผยแพร่แล้วแก้โครงไม่ได้ (ตัวกันในฐาน) จึงล้างต้นไม้ของเรือ seed ลำนี้ (id ตายตัวเท่านั้น)
//   ใน tx เดียวด้วยทางหนี `SET LOCAL shark.ledger_purge = 'on'` แล้วสร้างใหม่ · ไม่แตะเรือ/ประเภทอื่นของร้าน
const liveaboardExpected: Record<string, unknown> = {};
{
  const L = LIVEABOARD_SEED;
  const T = D.tenant.id;
  const U = L.unitId;
  const V = L.vessel.id;
  const base = { tenantId: T, unitId: U };
  const typeId = (k: string) => `tripsqc-cabintype-${k}`;
  const verId = (v: number) => `tripsqc-deckplan-v${v}`;
  const ck = (code: string) => `tripsqc-ck-${code}`;
  const features = (code: string, type: string) => (code === "S5" ? { sizeSqm: 8, windowKind: "ช่องกลม" } : type === "D" ? { sizeSqm: 12 } : null); // ภาพ 09
  const vessel = { id: V, ...base, code: L.vessel.code, name: L.vessel.name, status: "ACTIVE", maxGuests: L.vessel.maxGuests, licenceCapacity: null, grossTonnage: null, lengthM: null, homePort: null, photoFileIds: [] as string[], resourceId: null };
  const types = L.cabinTypes.map((t) => ({
    id: t.id, ...base, vesselId: t.vesselBound ? V : null, code: t.code, name: t.name, description: null, basePriceMinor: t.basePriceMinor, currency: t.currency, photoFileIds: [] as string[], sortOrder: t.sortOrder, status: "ACTIVE",
  }));
  type CabinIn = { code: string; deck: string; type: string };
  const planOf = (v: number, cabins: readonly CabinIn[]) => {
    const vid = verId(v);
    const decks = L.decks.map((d) => ({ id: `${vid}-deck-${d.key}`, ...base, versionId: vid, name: d.name, sortOrder: d.sortOrder, canvas: { mode: "GRID", cols: 12, rows: 2 }, backgroundFileId: null, areas: [] as unknown[] }));
    const per = new Map<string, number>();
    const cabinRows = cabins.map((c) => {
      const i = per.get(c.deck) ?? 0;
      per.set(c.deck, i + 1);
      const bed = L.bedOf[c.type as keyof typeof L.bedOf];
      return { id: `${vid}-cabin-${c.code}`, ...base, versionId: vid, vesselId: V, deckId: `${vid}-deck-${c.deck}`, cabinKey: ck(c.code), code: c.code, cabinTypeId: typeId(c.type), bedType: bed.bedType, sellPerBerth: bed.sellPerBerth, layout: { x: i * 2, y: 0, w: 2, h: 1 }, sortOrder: i };
    });
    const berthRows = cabinRows.flatMap((c) => {
      const deckSort = L.decks.find((d) => `${vid}-deck-${d.key}` === c.deckId)?.sortOrder ?? 0;
      const bed = L.bedOf[cabins.find((x) => x.code === c.code)?.type as keyof typeof L.bedOf];
      return bed.berths.map(([code, kind], i) => ({ id: `${c.id}-berth-${i}`, ...base, versionId: vid, cabinId: c.id, berthKey: `tripsqc-bk-${c.code}-${i}`, code, sortOrder: i, sortKey: trips.berthSortKey(deckSort, c.sortOrder, i), bedKind: kind, sellable: true }));
    });
    return { decks, cabins: cabinRows, berths: berthRows };
  };
  const p2 = planOf(L.v2.version, L.v2.cabins);
  const p3 = planOf(L.v3.version, L.v3.cabins);
  const profiles = L.v3.cabins.map((c) => ({ id: `tripsqc-cabinprofile-${c.code}`, ...base, vesselId: V, cabinKey: ck(c.code), photoFileIds: [] as string[], features: features(c.code, c.type), ensuite: true, internalNote: null }));
  const versions = [
    { id: verId(2), ...base, vesselId: V, version: 2, status: "PUBLISHED", effectiveFrom: L.v2.effectiveFrom, basedOnVersionId: null, publishedById: null, retiredAt: null, berthCount: p2.berths.length, sellableBerthCount: p2.berths.filter((b) => b.sellable).length, impactReport: null, note: null },
    { id: verId(3), ...base, vesselId: V, version: 3, status: "DRAFT", effectiveFrom: L.v3.effectiveFrom, basedOnVersionId: verId(2), publishedById: null, retiredAt: null, berthCount: null, sellableBerthCount: null, impactReport: null, note: null },
  ];
  // ตรวจแผนก่อนเขียน (กุญแจ v3 ต้องตามฐาน v2 · ไม่มีคำเตือน)
  const asPlan = (p: typeof p2) => ({ vesselId: V, decks: p.decks, cabins: p.cabins, berths: p.berths });
  const cabinTypes = types.map((t) => ({ id: t.id, code: t.code, vesselId: t.vesselId, status: t.status }));
  for (const [name, p, o] of [["v2", p2, {}], ["v3", p3, { base: asPlan(p2), everCabinKeys: p2.cabins.map((c) => c.cabinKey), everBerthKeys: p2.berths.map((b) => b.berthKey) }]] as const) {
    const issues = trips.validatePlan(asPlan(p), { maxGuests: vessel.maxGuests, licenceCapacity: vessel.licenceCapacity, cabinTypes, ...o });
    if (issues.length) throw new Error(`seed L1.1: ผัง ${name} ไม่ผ่าน validatePlan ${JSON.stringify(issues.map((i) => i.code))}`);
  }
  const fullOf = (p: typeof p2) => p.berths.reduce((s, b) => s + (types.find((t) => t.id === p.cabins.find((c) => c.id === b.cabinId)?.cabinTypeId)?.basePriceMinor ?? 0), 0);
  if (fullOf(p2) !== L.fullBoatSatang.v2 || fullOf(p3) !== L.fullBoatSatang.v3) throw new Error(`seed L1.1: เต็มลำ ${fullOf(p2)}/${fullOf(p3)} ไม่ตรงภาพ`);

  // อ่านของเดิมมาเทียบ (ไม่นับ createdAt/updatedAt/publishedAt)
  const ymd = (x: unknown) => (x instanceof Date ? x.toISOString().slice(0, 10) : x);
  const pick = (rows: Record<string, unknown>[], want: Record<string, unknown>[]) =>
    canon(rows.map((r) => Object.fromEntries(Object.keys(want[0] ?? {}).map((k) => [k, k === "effectiveFrom" ? ymd(r[k]) : r[k] !== null && typeof r[k] === "object" && "toNumber" in (r[k] as object) ? Number(r[k]) : r[k]])) ).sort((a, b) => String(a.id).localeCompare(String(b.id))));
  const sorted = (xs: Record<string, unknown>[]) => canon([...xs].sort((a, b) => String(a.id).localeCompare(String(b.id))));
  const verIds = versions.map((v) => v.id);
  const curVessel = await prisma.vessel.findMany({ where: { tenantId: T, id: V } });
  const curTypes = await prisma.vesselCabinType.findMany({ where: { tenantId: T, OR: [{ id: { in: types.map((t) => t.id) } }, { vesselId: V }] } });
  const curVersions = await prisma.vesselDeckPlanVersion.findMany({ where: { tenantId: T, vesselId: V } });
  const curDecks = await prisma.vesselDeck.findMany({ where: { tenantId: T, versionId: { in: curVersions.map((v) => v.id) } } });
  const curCabins = await prisma.vesselCabin.findMany({ where: { tenantId: T, versionId: { in: curVersions.map((v) => v.id) } } });
  const curBerths = await prisma.vesselBerth.findMany({ where: { tenantId: T, versionId: { in: curVersions.map((v) => v.id) } } });
  const curProfiles = await prisma.vesselCabinProfile.findMany({ where: { tenantId: T, vesselId: V } });
  const R = (x: object[]) => x as unknown as Record<string, unknown>[];
  const same =
    pick(R(curVessel), [vessel]) === sorted([vessel]) &&
    pick(R(curTypes), types) === sorted(types) &&
    pick(R(curVersions), versions) === sorted(versions) &&
    pick(R(curDecks), [...p2.decks, ...p3.decks]) === sorted([...p2.decks, ...p3.decks]) &&
    pick(R(curProfiles), profiles) === sorted(profiles) &&
    pick(R(curCabins), [...p2.cabins, ...p3.cabins]) === sorted([...p2.cabins, ...p3.cabins]) &&
    pick(R(curBerths), [...p2.berths, ...p3.berths]) === sorted([...p2.berths, ...p3.berths]);
  if (!same) {
    const existed = curVessel.length > 0 || curTypes.length > 0;
    await prisma.$transaction(
      async (tx) => {
        let keptTypes = new Set<string>(); // ประเภทใช้ร่วมที่เคบินนอกเรือ seed อ้าง ⇒ ไม่ลบ · แก้ค่าแทน (มติรอบ 3 mn-6)
        if (existed) {
          await tx.$executeRawUnsafe(`SET LOCAL shark.ledger_purge = 'on'`); // ทางหนีของตัวกัน (DELETE เท่านั้น) — ล้างเรือ seed ลำนี้
          const vs = curVersions.map((v) => v.id);
          await tx.vesselBerth.deleteMany({ where: { tenantId: T, versionId: { in: vs } } });
          await tx.vesselCabin.deleteMany({ where: { tenantId: T, versionId: { in: vs } } });
          await tx.vesselDeck.deleteMany({ where: { tenantId: T, versionId: { in: vs } } });
          await tx.vesselDeckPlanVersion.deleteMany({ where: { tenantId: T, id: { in: vs } } });
          await tx.vesselCabinProfile.deleteMany({ where: { tenantId: T, vesselId: V } });
          const curTypeIds = curTypes.map((t) => t.id);
          const refd = await tx.vesselCabin.findMany({ where: { tenantId: T, cabinTypeId: { in: curTypeIds } }, select: { cabinTypeId: true }, distinct: ["cabinTypeId"] });
          keptTypes = new Set(refd.map((c) => c.cabinTypeId));
          await tx.vesselCabinType.deleteMany({ where: { tenantId: T, id: { in: curTypeIds.filter((id) => !keptTypes.has(id)) } } });
          await tx.vessel.deleteMany({ where: { tenantId: T, id: V } });
        }
        await tx.vessel.create({ data: vessel });
        await tx.vesselCabinType.createMany({ data: types.filter((t) => !keptTypes.has(t.id)).map((t) => ({ ...t, description: Prisma.DbNull })) });
        for (const t of types.filter((x) => keptTypes.has(x.id))) {
          const { id, tenantId: _t, unitId: _u, ...rest } = t; // ตัวตนแก้ไม่ได้ (ตัวกัน XE-6) · vesselId ที่ต่างจากเดิมบนประเภทที่ถูกอ้าง ⇒ ตัวกัน XH-7 ปฏิเสธ (ตั้งใจ)
          await tx.vesselCabinType.update({ where: { id }, data: { ...rest, description: Prisma.DbNull } });
        }
        await tx.vesselCabinProfile.createMany({ data: profiles.map((p) => ({ ...p, features: p.features ?? Prisma.DbNull })) });
        for (const [v, p] of [[versions[0], p2], [versions[1], p3]] as const) {
          await tx.vesselDeckPlanVersion.create({
            data: { ...v, status: "DRAFT", berthCount: null, sellableBerthCount: null, effectiveFrom: v.status === "DRAFT" ? new Date(`${v.effectiveFrom}T00:00:00Z`) : null, impactReport: Prisma.DbNull },
          });
          await tx.vesselDeck.createMany({ data: p.decks.map((d) => ({ ...d, areas: d.areas as Prisma.InputJsonValue[] })) });
          await tx.vesselCabin.createMany({ data: p.cabins });
          await tx.vesselBerth.createMany({ data: p.berths });
          if (v.status === "PUBLISHED")
            await tx.vesselDeckPlanVersion.update({
              where: { id: v.id },
              data: { status: "PUBLISHED", publishedAt: new Date(L.v2.publishedAt), effectiveFrom: new Date(`${v.effectiveFrom}T00:00:00Z`), berthCount: v.berthCount, sellableBerthCount: v.sellableBerthCount },
            });
        }
      },
      { timeout: 60_000, maxWait: 30_000 },
    );
    bump(existed ? updated : created, "vesselPlan");
  }
  console.log(`L1.1: เรือ ${L.vessel.code} · v2 ${p2.cabins.length} เคบิน ${p2.berths.length} เตียง (PUBLISHED) · v3 ${p3.cabins.length}/${p3.berths.length} (DRAFT) · ${same ? "ตรงแล้ว" : "เขียนใหม่"}`);
  Object.assign(liveaboardExpected, { unitId: U, vesselId: V, cabinTypeIds: Object.fromEntries(types.map((t) => [t.code, t.id])), versionIds: { v2: verIds[0], v3: verIds[1] } });
}
// ── /L1.1 liveaboard ──

// ═══════════════ สรุป (ต้องเหมือนเดิมทุกตัวอักษรเมื่อรันซ้ำ) ═══════════════
async function countsOf(tenantId: string) {
  const w = { tenantId };
  return {
    units: await prisma.businessUnit.count({ where: w }),
    memberships: await prisma.membership.count({ where: w }),
    parties: await prisma.party.count({ where: w }),
    ticketEvents: await prisma.ticketEvent.count({ where: w }),
    ticketTypes: await prisma.ticketType.count({ where: w }),
  };
}
const summary = {
  dive: await countsOf(D.tenant.id),
  aquarium: await countsOf(A.tenant.id),
  users: await prisma.user.count({ where: { email: { in: TRIPS_EMAILS } } }),
  // TRIPS T0.2 ▸ ◂
  tripsDive: {
    products: await prisma.tripProduct.count({ where: { tenantId: D.tenant.id } }),
    options: await prisma.tripOption.count({ where: { tenantId: D.tenant.id } }),
    paxTypes: await prisma.tripPaxType.count({ where: { tenantId: D.tenant.id } }),
    extras: await prisma.tripExtra.count({ where: { tenantId: D.tenant.id } }),
  },
};
const expected = {
  note: "สร้างโดย scripts/seed-trips-qc.mts (ใบ P0.1 + T0.2) — ข้อสอบ TRIPS อ่าน id จากที่นี่ · ค่าเงินอยู่ที่ scripts/trips-fixture.mts",
  dive: {
    tenantId: D.tenant.id,
    slug: D.tenant.slug,
    unitId: D.units.main.id,
    userIds: D.users.map((u) => u.userId),
    partyIds: DIVE_PARTIES.map((p) => p.id),
    tripsUnitId: D.units.trips.id, // TRIPS T0.2
    productIds: tripProductIds, // TRIPS T0.2 (คงไว้เพื่อความเข้ากันได้)
    products: tripProducts, // TRIPS T0.2 r2 ▸ <slug> → { productId, options{ชื่อไทย: id}, paxTypes{code: id}, extras{kind: id} } ◂
  },
  aquarium: {
    tenantId: A.tenant.id,
    slug: A.tenant.slug,
    unitId: A.units.main.id,
    userIds: A.users.map((u) => u.userId),
    partyIds: AQUARIUM_PARTIES.map((p) => p.id),
    ticketEventId: tickets.eventId,
    ticketTypeIds: tickets.typeIds,
  },
  counts: summary,
};
// ── T0.3 departures ──
Object.assign(expected.dive, { departureIds: tripsDepartures.departureIds, resourceIds: tripsDepartures.resourceIds });
// ── /T0.3 departures ──
// ── T0.6 booking ── ข้อสอบ T0.6 (SD) อ่านรอบที่ `dive.departures` — ชื่อเดียวกับ departureIds (ค่าเดียวกัน) ◂
Object.assign(expected.dive, { departures: tripsDepartures.departureIds });
// ── /T0.6 booking ──
// ── T1.9 setup ── id ของร้านดำน้ำกะตะ (ฉากภาพ T1.9b) ◂
Object.assign(expected, { kata: { tenantId: K.tenant.id, slug: K.tenant.slug, setupUnitId: K.units.setup.id, legacyUnitId: K.units.legacy.id, userIds: Object.fromEntries(K.users.map((u) => [u.key, u.userId])) } });
// ── /T1.9 setup ──
// ── T1.4b runs ── id ของร้านจัดรถ (ฉากภาพ T1.4b รอบ b) ◂
Object.assign(expected, { runs: runsExpected });
// ── /T1.4b runs ──
// ── L1.1 liveaboard ── id ของเรือ seed (ฉากภาพ 08/09) ◂
Object.assign(expected, { liveaboard: liveaboardExpected });
// ── /L1.1 liveaboard ──
writeFileSync(TRIPS_EXPECTED_PATH, JSON.stringify(expected, null, 2) + "\n");

const wrote = has(created) || has(updated);
console.log(`อันดามันไดฟ์: ${JSON.stringify(summary.dive)}`);
console.log(`อควาเรียมอันดามัน: ${JSON.stringify(summary.aquarium)} · ผู้ใช้ TRIPS ${summary.users}`);
console.log(
  wrote
    ? `เขียนรอบนี้: สร้าง ${JSON.stringify(created)} · แก้ ${JSON.stringify(updated)} · เฉลย ${TRIPS_EXPECTED_PATH} · ${Math.round((Date.now() - t0) / 1000)} วิ`
    : `ไม่มีการเขียน (ตรงฟิกซ์เจอร์แล้ว) · เฉลย ${TRIPS_EXPECTED_PATH} · ${Math.round((Date.now() - t0) / 1000)} วิ`,
);
console.log(`SEED_SUMMARY ${JSON.stringify(summary)}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "seed-trips-qc", ok: true, created, updated })}`);
await prisma.$disconnect();
