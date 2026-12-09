// unseed-trips-t14b-andaman.mts — ลบแถวที่ seed ของ T1.4b รอบ a (842f02091) เคยเพิ่มไว้ในร้าน seed ร่วม andaman-dive (มติผู้คุมรอบ 4 "seed")
//
// ใช้ (ผู้เรียกครอบล็อกคิวเอง):
//   bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/unseed-trips-t14b-andaman.mts          # ดูอย่างเดียว
//   bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/unseed-trips-t14b-andaman.mts --apply  # ลบ (ธุรกรรมเดียว)
//
// ระบุแถวด้วยตัวระบุที่แน่นอนเท่านั้น (ไม่ลบกว้าง):
//   ตะกร้า = คีย์กันซ้ำ "st:<เจ้าของร้าน seed>:seed-t14b-<pattra|chen|wittaya>[@<หน่วย TRIPS>]" ของร้าน andaman-dive
//   การจอง = การจองที่มาจากตะกร้าเหล่านั้น · รอบ = รอบของการจองเหล่านั้น (ต้องเป็นวัน 2026-12-05 ไม่มีกฎซ้ำ และไม่มีการจอง/ถือที่อื่น — ไม่งั้นหยุด)
//   + ถือที่ · บรรทัดการจอง · งวดชำระ ของการจองเหล่านั้น · รถในแผน/แถวแผน/แถวใช้รถ ของรอบนั้น · OutboxEvent ตามคีย์ของแถวเหล่านั้น · AuditLog ที่ target = แถวเหล่านั้น
//   ไม่แตะ Party (มีมาก่อน) · ตัวนับเลขจอง · ร้านอื่น · รันซ้ำเมื่อลบแล้ว = ไม่พบอะไร
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { SHOP_DIVE } from "./trips-fixture.mjs";

loadTripsQcEnv("unseed-trips-t14b-andaman");
const APPLY = process.argv.includes("--apply");
const { prisma } = await import("@/lib/core/db");

const T = SHOP_DIVE.tenant.id;
const U = SHOP_DIVE.units.trips.id;
const OWNER = SHOP_DIVE.users[0].userId;
const DATE = "2026-12-05";
const KEYS = ["pattra", "chen", "wittaya"].flatMap((k) => [`st:${OWNER}:seed-t14b-${k}@${U}`, `st:${OWNER}:seed-t14b-${k}`]);

type Plan = { baskets: string[]; bookings: string[]; holds: string[]; deps: string[] };
async function find(db: typeof prisma): Promise<Plan> {
  const baskets = (await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "SellBasket" WHERE "tenantId" = ${T} AND "idempotencyKey" = ANY(${KEYS}::text[])`).map((x) => x.id);
  const bookings = baskets.length
    ? (await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "TripBooking" WHERE "tenantId" = ${T} AND "unitId" = ${U} AND "basketId" = ANY(${baskets}::text[])`).map((x) => x.id)
    : [];
  const deps = bookings.length
    ? (await db.$queryRaw<{ id: string }[]>`SELECT DISTINCT "departureId" AS "id" FROM "TripBooking" WHERE "id" = ANY(${bookings}::text[])`).map((x) => x.id)
    : [];
  const holds = baskets.length
    ? (await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "TripHold" WHERE "tenantId" = ${T} AND ("basketId" = ANY(${baskets}::text[]) OR "bookingId" = ANY(${bookings}::text[]))`).map((x) => x.id)
    : [];
  return { baskets, bookings, holds, deps };
}
async function guard(db: typeof prisma, p: Plan): Promise<void> {
  if (p.bookings.length > 3 || p.deps.length > 1) throw new Error(`พบเกินที่ seed สร้าง: ${JSON.stringify({ bookings: p.bookings.length, deps: p.deps.length })} — หยุด`);
  for (const d of p.deps) {
    const row = (await db.$queryRaw<{ localDate: string; scheduleId: string | null; unitId: string }[]>`
      SELECT to_char("localDate", 'YYYY-MM-DD') AS "localDate", "scheduleId", "unitId" FROM "TripDeparture" WHERE "id" = ${d} AND "tenantId" = ${T}`)[0];
    if (!row || row.localDate !== DATE || row.scheduleId !== null || row.unitId !== U) throw new Error(`รอบ ${d} ไม่ใช่รอบที่ seed T1.4b สร้าง: ${JSON.stringify(row)} — หยุด`);
    const otherB = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM "TripBooking" WHERE "departureId" = ${d} AND NOT ("id" = ANY(${p.bookings}::text[]))`;
    const otherH = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM "TripHold" WHERE "departureId" = ${d} AND NOT ("id" = ANY(${p.holds}::text[]))`;
    const otherI = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM "TripBookingItem" WHERE "departureId" = ${d} AND NOT ("bookingId" = ANY(${p.bookings}::text[]))`;
    const runs = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM "TripVehicleRun" WHERE "departureId" = ${d}`;
    if ((otherB[0]?.n ?? 0) + (otherH[0]?.n ?? 0) + (otherI[0]?.n ?? 0) > 0 || (runs[0]?.n ?? 0) > 1)
      throw new Error(`รอบ ${d} มีแถวอื่นที่ไม่ใช่ของ seed: ${JSON.stringify({ bookings: otherB[0]?.n, holds: otherH[0]?.n, items: otherI[0]?.n, runs: runs[0]?.n })} — หยุด`);
  }
}

const p = await find(prisma);
console.log(`พบ: ตะกร้า ${p.baskets.length} · การจอง ${p.bookings.length} · ถือที่ ${p.holds.length} · รอบ ${p.deps.length} ${JSON.stringify(p)}`);
if (!p.baskets.length && !p.bookings.length) {
  console.log("ไม่มีอะไรให้ลบ (ลบแล้ว หรือ seed รอบ a ไม่เคยลงฐานนี้)");
  await prisma.$disconnect();
  process.exit(0);
}
await guard(prisma, p);
if (!APPLY) {
  console.log("ดูอย่างเดียว — ใส่ --apply เพื่อลบ");
  await prisma.$disconnect();
  process.exit(0);
}
const out = await prisma.$transaction(
  async (tx) => {
    const q = await find(tx as unknown as typeof prisma);
    if (JSON.stringify(q) !== JSON.stringify(p)) throw new Error("ข้อมูลเปลี่ยนระหว่างตรวจ — หยุด");
    await guard(tx as unknown as typeof prisma, q);
    const n: Record<string, number> = {};
    const outboxKeys = [
      ...q.bookings.flatMap((b) => [`trips.booking.created:${b}`, `trips.booking.confirmed:${b}`]),
      ...q.deps.map((d) => `trips.departure.created:${d}`),
      ...q.holds.map((h) => `trips.hold.created:${h}`),
    ];
    const targets = [...q.deps, ...q.bookings, ...q.holds];
    n.TripVehicleRun = await tx.$executeRaw`DELETE FROM "TripVehicleRun" WHERE "tenantId" = ${T} AND "unitId" = ${U} AND "departureId" = ANY(${q.deps}::text[])`;
    n.TripPickupPlan = await tx.$executeRaw`DELETE FROM "TripPickupPlan" WHERE "tenantId" = ${T} AND "unitId" = ${U} AND "departureId" = ANY(${q.deps}::text[])`;
    n.TripPaymentDue = await tx.$executeRaw`DELETE FROM "TripPaymentDue" WHERE "tenantId" = ${T} AND "bookingId" = ANY(${q.bookings}::text[])`;
    n.TripBookingItem = await tx.$executeRaw`DELETE FROM "TripBookingItem" WHERE "tenantId" = ${T} AND "bookingId" = ANY(${q.bookings}::text[])`;
    n.TripHold = await tx.$executeRaw`DELETE FROM "TripHold" WHERE "tenantId" = ${T} AND "id" = ANY(${q.holds}::text[])`;
    n.TripBooking = await tx.$executeRaw`DELETE FROM "TripBooking" WHERE "tenantId" = ${T} AND "unitId" = ${U} AND "id" = ANY(${q.bookings}::text[])`;
    n.SellBasket = await tx.$executeRaw`DELETE FROM "SellBasket" WHERE "tenantId" = ${T} AND "id" = ANY(${q.baskets}::text[])`;
    n.TripResourceUse = await tx.$executeRaw`DELETE FROM "TripResourceUse" WHERE "tenantId" = ${T} AND "unitId" = ${U} AND "departureId" = ANY(${q.deps}::text[])`;
    n.TripDeparture = await tx.$executeRaw`DELETE FROM "TripDeparture" WHERE "tenantId" = ${T} AND "unitId" = ${U} AND "id" = ANY(${q.deps}::text[])`;
    n.OutboxEvent = await tx.$executeRaw`DELETE FROM "OutboxEvent" WHERE "tenantId" = ${T} AND "idempotencyKey" = ANY(${outboxKeys}::text[])`;
    n.AuditLog = await tx.$executeRaw`DELETE FROM "AuditLog" WHERE "tenantId" = ${T} AND "targetId" = ANY(${targets}::text[])
      AND "action" = ANY(${["trips.departure.create", "trips.hold.place", "trips.hold.convert", "trips.booking.create", "trips.resource.assign", "trips.runs.saved"]}::text[])`;
    return n;
  },
  { maxWait: 15_000, timeout: 60_000 },
);
console.log(`ลบแล้ว: ${JSON.stringify(out)}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "unseed-trips-t14b-andaman", ok: true, deleted: out })}`);
await prisma.$disconnect();
