// ─────────────────────────────────────────────────────────────
// trips/jobs.ts — ทางเข้าข้ามร้านไฟล์เดียวของโมดูล trips (CC §A.4) · RUN TRIPS T0.3 (T0.4 ต่อท้าย)
// ใบสั่ง ledger/trips-briefs/T0.3.md §3.5 §5 · รอบแก้ r2 (มติผู้คุม B · D · E)
//
// 🔴 ไฟล์เดียวในโมดูล trips ที่ import `prisma` ดิบได้ (fitness F5 50→51 = ORACLE-EDIT ผู้คุม) · เหตุ: งานตามเวลาต้องไล่กฎ/หน่วย "ก่อนรู้ร้าน"
//    อ่านอย่างเดียวที่นี่ (หา tenantId/unitId) แล้วเรียกบริการต่อร้านด้วย tenantDb (departures.ts) — ไม่มีการเขียนผ่าน prisma ดิบ
// 🔴 แยกความล้ม: ร้าน/หน่วย/กฎที่ล้ม ⇒ จดใน `failed` (รหัสสั้น · ไม่มีข้อความดิบ/ข้อมูลบุคคล) แล้วไปต่อ · บันทึก ops ครั้งเดียวต่อรอบงาน
//    กฎที่ล้มไม่ถูกลองซ้ำในรอบงานเดียวกัน (รอบหน้าค่อยลองใหม่)
// 🔴 idempotent: materialize = advisory lock ต่อกฎ + unique (scheduleId, localDate) · minPax = ล็อกแถวรอบ + CAS + คีย์ outbox ⇒ สองรอบซ้อน = ผลเดียว
// 🔴 เคารพ signal: หยุดก่อนเริ่มกฎ/หน่วยถัดไป (และระหว่างช่วงของ materialize)
// ─────────────────────────────────────────────────────────────
import { prisma } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { errorCodeOf, evaluateMinPaxCore, materializeCore } from "./departures";
import { addDaysYmd, utcToLocal } from "./departures-core";
import { isFail, systemGate } from "./resources";
// ── T0.4 capacity ── (ตัวกวาดหมดเวลา · เสนอที่รายการรอ)
import { Prisma } from "@prisma/client";
import { SWEEP_PAGE_SIZE } from "./capacity-core";
import { CapacityAbort, type Gate, type SweepGroup } from "./capacity";
import { expireHoldsBatch, jobGate, sweepPolicies } from "./capacity-service";
import { offerWaitlistForDeparture } from "./waitlist";
// ── /T0.4 capacity ──
// ── T0.7 money ── (งาน trips.paymentDue)
import { resolveSettings, resolveSettingsMany } from "@/lib/core/settings"; // T1.8a ▸ + resolveSettingsMany ◂
import { emitDueReminders, markTripDueOverdue, reminderDayOf, retryTripAutoRelease, type AutoReleaseInTx } from "./money";
import { autoReleaseOverdueInTx } from "./refund";
import { inQuietWindow } from "@/lib/core/quiet-hours"; // T1.8a ▸ ◂
import { TRIPS_MSG_KINDS_A } from "./notify-core";
import { tripsOutOfBudget, tripsReminderScan, tripsRetryScan } from "./notify";
// ── /T0.7 money ──

export type TripJobOpts = { tenantIds?: string[]; signal?: AbortSignal };
export type TripJobFailure = { tenantId: string; unitId?: string; scheduleId?: string; departureId?: string; code: string };

/** ผลพลาดที่เป็นสถานะปกติของกฎ (ไม่ใช่ความล้ม) — ข้ามเงียบ */
const BENIGN = new Set(["HORIZON_OFF", "SCHEDULE_PAUSED", "PRODUCT_ARCHIVED", "OPTION_INACTIVE"]);

async function reportFailures(job: string, failed: TripJobFailure[]) {
  if (!failed.length) return;
  await logOps("WARN", "trips.jobs", `${job}: ล้ม ${failed.length} รายการ`, { detail: JSON.stringify(failed.slice(0, 100)) });
}

/**
 * ทุกกฎที่ไม่พัก ⇒ materialize (ตรรกะเดียวกับ action) — `tenantIds` จำกัดร้าน (QC/รันมือ)
 * schedules = กฎที่สร้างครบหน้าต่างแล้ว · incomplete = กฎที่หยุดกลางทาง (ช่วงที่ commit แล้วคงอยู่) · skipped = สถานะปกติ (พัก/ปิดสร้างล่วงหน้า/เก็บสินค้า)
 */
export async function runGenerateDepartures(
  now: Date,
  opts?: TripJobOpts,
): Promise<{ schedules: number; created: number; incomplete: number; skipped: number; failed: TripJobFailure[] }> {
  const out = { schedules: 0, created: 0, incomplete: 0, skipped: 0, failed: [] as TripJobFailure[] };
  const schedules = await prisma.tripSchedule.findMany({
    where: {
      pausedAt: null,
      ...(opts?.tenantIds ? { tenantId: { in: opts.tenantIds } } : {}),
      // กฎที่จบไปแล้ว (dateTo ก่อนเมื่อวานตาม UTC) ไม่มีวันให้สร้าง — ตัดทิ้งก่อนรู้เขตเวลาร้าน (เผื่อ 1 วัน)
      OR: [{ dateTo: null }, { dateTo: { gte: new Date(`${addDaysYmd(now.toISOString().slice(0, 10), -1)}T00:00:00.000Z`) } }],
    },
    select: { id: true, tenantId: true, unitId: true },
    orderBy: [{ tenantId: "asc" }, { unitId: "asc" }, { id: "asc" }],
  });
  const badUnits = new Set<string>();
  for (const s of schedules) {
    if (opts?.signal?.aborted) break;
    if (badUnits.has(`${s.tenantId}:${s.unitId}`)) continue;
    try {
      const g = await systemGate(s.tenantId, s.unitId);
      if (!g) {
        badUnits.add(`${s.tenantId}:${s.unitId}`);
        out.failed.push({ tenantId: s.tenantId, unitId: s.unitId, code: "UNIT_NOT_TRIPS" });
        continue;
      }
      const r = await materializeCore(g, s.id, now, opts?.signal);
      if (isFail(r)) {
        if (BENIGN.has(r.code)) out.skipped++;
        else out.failed.push({ tenantId: s.tenantId, unitId: s.unitId, scheduleId: s.id, code: r.code });
        continue;
      }
      out.created += r.created.length;
      if (r.complete) out.schedules++;
      else {
        out.incomplete++;
        if (r.stoppedBy && !BENIGN.has(r.stoppedBy) && r.stoppedBy !== "ABORTED") out.failed.push({ tenantId: s.tenantId, unitId: s.unitId, scheduleId: s.id, code: r.stoppedBy });
      }
    } catch (e) {
      out.failed.push({ tenantId: s.tenantId, unitId: s.unitId, scheduleId: s.id, code: errorCodeOf(e) });
    }
  }
  await reportFailures("trips.generateDepartures", out.failed);
  return out;
}

/** หน่วย TRIPS ทุกหน่วย ⇒ ประเมินขั้นต่ำ ณ เวลาตัดสิน (ตรรกะเดียวกับ evaluateMinPax) — ไม่สแกนรอบทั้งหมด (departures.ts อ่านเฉพาะรอบที่ถึงเวลาตัดสิน) */
export async function runMinPaxCheck(
  now: Date,
  opts?: TripJobOpts,
): Promise<{ units: number; checked: number; guaranteed: number; belowMin: number; failed: TripJobFailure[] }> {
  const out = { units: 0, checked: 0, guaranteed: 0, belowMin: 0, failed: [] as TripJobFailure[] };
  const units = await prisma.businessUnit.findMany({
    where: { type: "TRIPS", ...(opts?.tenantIds ? { tenantId: { in: opts.tenantIds } } : {}) },
    select: { id: true, tenantId: true },
    orderBy: [{ tenantId: "asc" }, { id: "asc" }],
  });
  for (const u of units) {
    if (opts?.signal?.aborted) break;
    try {
      const g = await systemGate(u.tenantId, u.id);
      if (!g) continue;
      const r = await evaluateMinPaxCore(g, now, opts?.signal);
      out.units++;
      out.checked += r.checked;
      out.guaranteed += r.guaranteed.length;
      out.belowMin += r.belowMin.length;
      for (const f of r.failed) out.failed.push({ tenantId: u.tenantId, unitId: u.id, departureId: f.departureId, code: f.code });
    } catch (e) {
      out.failed.push({ tenantId: u.tenantId, unitId: u.id, code: errorCodeOf(e) });
    }
  }
  await reportFailures("trips.minPaxCheck", out.failed);
  return out;
}

// ── T0.4 capacity ──
// ใบสั่ง ledger/trips-briefs/T0.4.md §3.7 §4 ข้อ 5 · CC §D.4 · r2 ข้อ 7 ข้อ 12 — อ่านอย่างเดียวด้วย prisma ดิบ (หา tenant/unit/รอบ "ก่อนรู้ร้าน")
// แล้วเขียนด้วย tenantDb (capacity-service → capacity.ts) · ความล้มจดรวมต่อ (ร้าน, หน่วย, รหัส) พร้อมจำนวน · เคารพ signal + deadline
export type CapacityJobOpts = TripJobOpts & { deadline?: number };
/** ความล้มรวมต่อร้าน/หน่วย/รหัส (ไม่ใช่ทีละรอบ · r2 ข้อ 7) */
export type CapacityJobFailure = { tenantId: string; unitId: string; code: string; count: number };
const capCodeOf = (e: unknown) => (e instanceof CapacityAbort ? e.code : errorCodeOf(e));
const stopped = (opts?: CapacityJobOpts) => opts?.signal?.aborted === true || (typeof opts?.deadline === "number" && Date.now() >= opts.deadline);
class FailureTally {
  private readonly m = new Map<string, CapacityJobFailure>();
  add(tenantId: string, unitId: string, code: string, n = 1) {
    const k = `${tenantId}|${unitId}|${code}`;
    const cur = this.m.get(k) ?? { tenantId, unitId, code, count: 0 };
    cur.count += n;
    this.m.set(k, cur);
  }
  list(): CapacityJobFailure[] {
    return [...this.m.values()];
  }
}

type DueRow = { id: string; tenantId: string; unitId: string; departureId: string; productId: string | null; waiters: boolean };
/**
 * อ่าน hold ครบกำหนดไม่ล็อก (ACTIVE ∧ expiresAt ≤ now · เรียง departureId, id · หน้าละ 200 · ดัชนีบางส่วน) → รวมต่อหน่วย →
 * ธุรกรรมเดียวต่อชุดของหน่วย (expireHoldsBatch) · ค่าตั้งโหลดเฉพาะรอบที่มีคนรอ (ใช้เสนอที่เท่านั้น — ค่าตั้งเสียยังปล่อย hold ได้)
 * วนหน้าจนหมด · รอบที่ล้ม/ไม่คืบหน้า (คนอื่นกวาดไปแล้ว) ถูกข้ามในหน้าถัดไป ⇒ จบเสมอ
 */
export async function runExpireHolds(
  now: Date,
  opts?: CapacityJobOpts,
): Promise<{ expired: number; departures: number; offered: number; failed: CapacityJobFailure[] }> {
  const out = { expired: 0, departures: 0, offered: 0 };
  const tally = new FailureTally();
  const skip = new Set<string>();
  const gates = new Map<string, Gate | null>();
  const iso = now.toISOString();
  while (!stopped(opts)) {
    const tenantFilter = opts?.tenantIds ? Prisma.sql`AND h."tenantId" = ANY(${opts.tenantIds}::text[])` : Prisma.empty;
    const skipFilter = skip.size ? Prisma.sql`AND NOT (h."departureId" = ANY(${[...skip]}::text[]))` : Prisma.empty;
    const due = await prisma.$queryRaw<DueRow[]>`
      SELECT h."id", h."tenantId", h."unitId", h."departureId", d."productId",
        EXISTS (SELECT 1 FROM "TripWaitlist" w WHERE w."departureId" = h."departureId" AND w."tenantId" = h."tenantId" AND w."status" = 'WAITING') AS "waiters"
      FROM "TripHold" h LEFT JOIN "TripDeparture" d ON d."id" = h."departureId" AND d."tenantId" = h."tenantId"
      WHERE h."status" = 'ACTIVE' AND h."expiresAt" <= ${iso}::timestamp ${tenantFilter} ${skipFilter}
      ORDER BY h."departureId", h."id" LIMIT ${SWEEP_PAGE_SIZE}`;
    if (!due.length) break;
    const units = new Map<string, { tenantId: string; unitId: string; groups: Map<string, { productId: string | null; waiters: boolean; ids: string[] }> }>();
    for (const h of due) {
      const uk = `${h.tenantId}|${h.unitId}`;
      const u = units.get(uk) ?? { tenantId: h.tenantId, unitId: h.unitId, groups: new Map() };
      const grp = u.groups.get(h.departureId) ?? { productId: h.productId, waiters: h.waiters, ids: [] };
      grp.ids.push(h.id);
      u.groups.set(h.departureId, grp);
      units.set(uk, u);
    }
    for (const u of units.values()) {
      if (stopped(opts)) break;
      const depIds = [...u.groups.keys()];
      try {
        const uk = `${u.tenantId}|${u.unitId}`;
        if (!gates.has(uk)) gates.set(uk, await jobGate(u.tenantId, u.unitId));
        const g = gates.get(uk);
        if (!g) {
          tally.add(u.tenantId, u.unitId, "UNIT_NOT_TRIPS", depIds.length);
          for (const id of depIds) skip.add(id);
          continue;
        }
        const withWaiters = [...u.groups.entries()].filter(([, x]) => x.waiters && x.productId).map(([id, x]) => ({ id, productId: x.productId as string }));
        const sp = await sweepPolicies(g, withWaiters, now);
        if (sp.invalid) tally.add(u.tenantId, u.unitId, "SETTINGS_INVALID_OFFER_SKIPPED", withWaiters.length);
        const groups: SweepGroup[] = [...u.groups.entries()].map(([departureId, x]) => ({ departureId, holdIds: x.ids }));
        const r = await expireHoldsBatch(g, groups, sp.policies, now);
        out.expired += r.expired;
        out.offered += r.offered;
        out.departures += r.departures;
        for (const f of r.failed) tally.add(u.tenantId, u.unitId, f.code);
        for (const id of r.done) skip.add(id);
      } catch (e) {
        tally.add(u.tenantId, u.unitId, capCodeOf(e), depIds.length);
        for (const id of depIds) skip.add(id);
      }
    }
  }
  const failed = tally.list();
  await reportFailures("trips.expireHolds", failed);
  return { ...out, failed };
}

type WaitDep = { tenantId: string; unitId: string; departureId: string };
/** หน้าต่างหมุนจุดเริ่มของงานรายการรอ (ช่วงเดียวกับรอบงาน 5 นาที — ค่าทางเทคนิค ไม่ใช่ตัวเลขธุรกิจ) */
const WAITLIST_ROTATE_MS = 300_000;
/**
 * รอบที่มี WAITING และ "ทำอะไรได้" เท่านั้น (r2 ข้อ 12 · r3 N5): หัวคิว (createdAt, id) ต้องการไม่เกินที่ว่างสาธารณะ + เปิดขาย + ยังไม่เลยปิดรับ/เริ่ม ⇒ เสนอ
 * (FIFO เคร่ง ใต้ล็อกรอบ) · เริ่มแล้ว (ทุกสถานะ)/ยกเลิก/เลยปิดรับ ⇒ WAITING → EXPIRED · รอบที่หัวคิวไม่พอดีไม่ถูกเลือก (ไม่กินหน้า)
 * จำกัดหน้าละ 200 รอบต่อรอบงาน · ลำดับหมุนตามช่วงเวลา (md5(id ‖ ช่วง)) ⇒ ทุกรอบถึงคิวแม้มีรอบที่ล้มซ้ำค้างอยู่
 */
export async function runWaitlistOffers(
  now: Date,
  opts?: CapacityJobOpts,
): Promise<{ departures: number; offered: number; expired: number; failed: CapacityJobFailure[] }> {
  const out = { departures: 0, offered: 0, expired: 0 };
  const tally = new FailureTally();
  const iso = now.toISOString();
  const bucket = String(Math.floor(now.getTime() / WAITLIST_ROTATE_MS));
  const tenantFilter = opts?.tenantIds ? Prisma.sql`AND d."tenantId" = ANY(${opts.tenantIds}::text[])` : Prisma.empty;
  const deps = await prisma.$queryRaw<WaitDep[]>`
    SELECT d."tenantId", d."unitId", d."id" AS "departureId"
    FROM "TripDeparture" d
    JOIN LATERAL (
      SELECT w."qty" FROM "TripWaitlist" w
      WHERE w."departureId" = d."id" AND w."tenantId" = d."tenantId" AND w."status" = 'WAITING'
      ORDER BY w."createdAt", w."id" LIMIT 1
    ) head ON true
    WHERE true ${tenantFilter}
      AND ( (d."capacity" - d."sold" - d."held" - d."reserved" >= head."qty" AND d."status" IN ('OPEN', 'GUARANTEED')
             AND d."startsAt" > ${iso}::timestamp AND (d."cutoffAt" IS NULL OR d."cutoffAt" > ${iso}::timestamp))
         OR d."startsAt" <= ${iso}::timestamp OR d."status" = 'CANCELLED' OR (d."cutoffAt" IS NOT NULL AND d."cutoffAt" <= ${iso}::timestamp) )
    ORDER BY md5(d."id" || ${bucket}) LIMIT ${SWEEP_PAGE_SIZE}`;
  for (const d of deps) {
    if (stopped(opts)) break;
    try {
      const r = await offerWaitlistForDeparture(d.tenantId, d.unitId, d.departureId, now, "trips.waitlistOffers");
      out.departures++;
      out.offered += r.offered.length;
      out.expired += r.expired;
    } catch (e) {
      tally.add(d.tenantId, d.unitId, capCodeOf(e));
    }
  }
  const failed = tally.list();
  await reportFailures("trips.waitlistOffers", failed);
  return { ...out, failed };
}
// ── /T0.4 capacity ──
// ── A1.4 quota ── TRIPS A1.4a1 ▸ งานคืนโควตาตามวัน = ขั้นแรกของ agency.releaseAllotments (ใบสั่ง ledger/trips-briefs/A1.4.md §1.3 · MAJOR-1/2 · H4 H9) ◂
//   ค้นข้ามร้านด้วย prisma ดิบ (อ่านอย่างเดียว · สถานะบัญชี CLOSED อ่านที่นี่ "ก่อน" เปิด tx · §4.1 OQ103) แล้วเขียนต่อรอบผ่าน quota.ts (tenantDb · runTx)
import { releaseAllotmentsCoreTx } from "./quota";
import { runTx } from "./capacity-service";
type DueAllot = { id: string; tenantId: string; unitId: string; slotId: string; cancelled: boolean };
type AllotJobFailure = TripJobFailure & { key: string };
export type ReleaseAllotmentsJobResult = { released: number; departures: number; more: boolean; failed: CapacityJobFailure[] };
/** หน้าต่างหมุนลำดับ (ชั่วโมง · แบบ jobs.ts:470) · รายงานแถวล้มเป็นชุด (ค่าทางเทคนิค ไม่ใช่ตัวเลขธุรกิจ) */
const RELEASE_ROTATE_MS = 3_600_000;
/** ขนาด detail ต่อก้อนรายงาน (< DETAIL_MAX 4000 ของ ops) · แบ่งตามขนาดจริง ไม่ใช่จำนวน ⇒ คีย์ทุกตัวไม่ถูกตัดแม้ id ยาว/รอบละหลายแถว (J3) */
const RELEASE_REPORT_CHARS = 3_500;
/** ก้อนรายงานตามขนาด JSON (≤ 100 รายการ = เพดานของ reportFailures) — คีย์อยู่หน้าแถวเสมอ */
function reportChunks<T>(items: readonly T[], maxChars = RELEASE_REPORT_CHARS): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  let size = 2;
  for (const it of items) {
    const n = JSON.stringify(it).length + 1;
    if (cur.length && (size + n > maxChars || cur.length >= 100)) {
      out.push(cur);
      cur = [];
      size = 2;
    }
    cur.push(it);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}
/**
 * แถวโควตาที่ยังไม่คืนและ (ถึงวันคืน ∨ รอบ CANCELLED ∨ บัญชี CLOSED) · ORDER BY md5(id ‖ ชั่วโมง) LIMIT 200 วนหน้า · รอบที่ทำแล้ว/ล้มในรอบงานนี้อยู่ในชุดข้าม skip ⇒ จบเสมอ ·
 * tx ละรอบ (ทุกแถวของรอบ ไม่ใช่เฉพาะแถวในหน้า): DUE ทุกแถวที่ถึงวันคืน · รอบ CANCELLED ⇒ NOW ทั้งรอบ · บัญชี CLOSED ⇒ NOW เฉพาะแถวนั้น (อ่านก่อน tx) ·
 * รอบที่ล้มไม่บังรอบอื่น (คิวอุดตัน ST-16) ·
 * แถวล้มรายงาน (reportFailures) ครั้งเดียวต่อ (แถว, วันของ now) — คีย์ "<allotmentId>@<YYYY-MM-DD>" ใน detail ของ OpsEvent · more = หยุดเพราะ signal/deadline
 */
export async function runReleaseAllotments(now: Date, opts?: CapacityJobOpts): Promise<ReleaseAllotmentsJobResult> {
  const out = { released: 0, departures: 0, more: false };
  const tally = new FailureTally();
  const rowFails: AllotJobFailure[] = [];
  const skip = new Set<string>();
  const gates = new Map<string, Gate | null>();
  const iso = now.toISOString();
  const day = iso.slice(0, 10);
  const bucket = String(Math.floor(now.getTime() / RELEASE_ROTATE_MS));
  for (;;) {
    if (stopped(opts)) {
      out.more = true;
      break;
    }
    const tenantFilter = opts?.tenantIds ? Prisma.sql`AND a."tenantId" = ANY(${opts.tenantIds}::text[])` : Prisma.empty;
    const skipFilter = skip.size ? Prisma.sql`AND NOT (a."slotId" = ANY(${[...skip]}::text[]))` : Prisma.empty;
    const due = await prisma.$queryRaw<DueAllot[]>`
      SELECT a."id", a."tenantId", d."unitId", a."slotId", (d."status" = 'CANCELLED') AS "cancelled"
      FROM "AgentAllotment" a JOIN "TripDeparture" d ON d."id" = a."slotId" AND d."tenantId" = a."tenantId"
        LEFT JOIN "AgentAccount" acc ON acc."id" = a."agentAccountId" AND acc."tenantId" = a."tenantId"
      WHERE a."releasedAt" IS NULL AND a."productKind" = 'TRIP' AND (a."releaseAt" <= ${iso}::timestamp OR d."status" = 'CANCELLED' OR acc."status" = 'CLOSED')
        ${tenantFilter} ${skipFilter}
      ORDER BY md5(a."id" || ${bucket}) LIMIT ${SWEEP_PAGE_SIZE}`;
    if (!due.length) break;
    const byDep = new Map<string, DueAllot[]>();
    for (const r of due) byDep.set(r.slotId, [...(byDep.get(r.slotId) ?? []), r]);
    for (const [departureId, rows] of byDep) {
      if (stopped(opts)) break;
      skip.add(departureId);
      const { tenantId, unitId } = rows[0];
      let code: string | null = null;
      try {
        const uk = `${tenantId}|${unitId}`;
        if (!gates.has(uk)) gates.set(uk, await jobGate(tenantId, unitId));
        const g = gates.get(uk);
        if (!g) code = "UNIT_NOT_TRIPS";
        else {
          const clock = { now, iso };
          const cancelled = rows.some((r) => r.cancelled);
          const closedIds = cancelled
            ? []
            : (
                await prisma.$queryRaw<{ id: string }[]>`
                  SELECT a."id" FROM "AgentAllotment" a JOIN "AgentAccount" acc ON acc."id" = a."agentAccountId" AND acc."tenantId" = a."tenantId"
                  WHERE a."tenantId" = ${tenantId} AND a."slotId" = ${departureId} AND a."releasedAt" IS NULL AND acc."status" = 'CLOSED'`
              ).map((r) => r.id);
          const res = await runTx(g, async (tx) => {
            let n = (await releaseAllotmentsCoreTx(tx, g, clock, { departureId, mode: cancelled ? "NOW" : "DUE" })).released.length;
            if (closedIds.length) n += (await releaseAllotmentsCoreTx(tx, g, clock, { departureId, mode: "NOW", allotmentIds: closedIds })).released.length;
            return n;
          });
          if (res.ok) {
            out.released += res.value;
            out.departures++;
          } else code = res.code;
        }
      } catch (e) {
        code = capCodeOf(e);
      }
      if (code === null) continue;
      tally.add(tenantId, unitId, code, rows.length);
      // ทุกแถวที่ค้างของรอบนี้ (ไม่ใช่เฉพาะแถวในหน้า) ⇒ คีย์ (แถว, วัน) คงที่ข้ามรอบงาน
      const stuck = await prisma.$queryRaw<{ id: string }[]>`
        SELECT a."id" FROM "AgentAllotment" a WHERE a."tenantId" = ${tenantId} AND a."slotId" = ${departureId} AND a."releasedAt" IS NULL AND a."productKind" = 'TRIP' ORDER BY a."id"`;
      for (const r of stuck) rowFails.push({ key: `${r.id}@${day}`, tenantId, unitId, departureId, code }); // คีย์หน้าแถว
    }
  }
  if (rowFails.length) {
    // H9: ครั้งเดียวต่อ (แถว, วัน) — ตัดแถวที่รายงานแล้ววันนี้ (คีย์อยู่ใน detail ของ OpsEvent ของงานนี้)
    const seen = await prisma.opsEvent.findMany({
      where: { source: "trips.jobs", message: { startsWith: "trips.releaseAllotments" }, detail: { contains: `@${day}` } }, // วันจาก now ที่ส่งเข้าเท่านั้น (J3)
      select: { detail: true },
    });
    const known = seen.map((x) => x.detail ?? "").join("\n");
    const fresh = rowFails.filter((f) => !known.includes(`"${f.key}"`));
    for (const chunk of reportChunks(fresh)) await reportFailures("trips.releaseAllotments", chunk);
  }
  return { ...out, failed: tally.list() };
}
// TRIPS A1.4a2 ▸ ตัวสำรอง agency.requestsExpire (ใบ A1.4 §1.4 · MINOR-6): คำขอ PENDING ที่ hold ไม่ ACTIVE แล้ว (ปกติ 0 · พบ > 0 = I9 หลุด) ⇒ ทีละแถว tx ละแถว ◂
import { reconcileRequestTx } from "./quota";
type StuckRequest = { id: string; tenantId: string; unitId: string; departureId: string };
export type RequestsReconcileResult = { checked: number; reconciled: number; more: boolean; failed: CapacityJobFailure[] };
/** ค้นข้ามร้าน (prisma ดิบ · อ่านอย่างเดียว · หน้าละ 200 · ชุดข้าม skip ⇒ จบเสมอ) → runTx ต่อแถว: 1a → FOR UPDATE SKIP LOCKED → CAS ตามสถานะ hold */
export async function runRequestsReconcile(now: Date, opts?: CapacityJobOpts): Promise<RequestsReconcileResult> {
  const out = { checked: 0, reconciled: 0, more: false };
  const tally = new FailureTally();
  const skip = new Set<string>();
  const gates = new Map<string, Gate | null>();
  const day = now.toISOString().slice(0, 10);
  const rowFails: AllotJobFailure[] = [];
  const fail = (r: StuckRequest, code: string) => {
    tally.add(r.tenantId, r.unitId, code);
    rowFails.push({ key: `${r.id}@${day}`, tenantId: r.tenantId, unitId: r.unitId, departureId: r.departureId, code }); // คีย์หน้าแถว
  };
  for (;;) {
    if (stopped(opts)) {
      out.more = true;
      break;
    }
    const tenantFilter = opts?.tenantIds ? Prisma.sql`AND r."tenantId" = ANY(${opts.tenantIds}::text[])` : Prisma.empty;
    const skipFilter = skip.size ? Prisma.sql`AND NOT (r."id" = ANY(${[...skip]}::text[]))` : Prisma.empty;
    const rows = await prisma.$queryRaw<StuckRequest[]>`
      SELECT r."id", h."tenantId", h."unitId", h."departureId" FROM "AgentRequest" r JOIN "TripHold" h ON h."id" = r."holdId" AND h."tenantId" = r."tenantId"
      WHERE r."status" = 'PENDING' AND r."kind" = 'BOOKING' AND h."status" <> 'ACTIVE' ${tenantFilter} ${skipFilter}
      ORDER BY r."id" LIMIT ${SWEEP_PAGE_SIZE}`;
    if (!rows.length) break;
    for (const r of rows) {
      if (stopped(opts)) break;
      skip.add(r.id);
      out.checked++;
      try {
        const uk = `${r.tenantId}|${r.unitId}`;
        if (!gates.has(uk)) gates.set(uk, await jobGate(r.tenantId, r.unitId));
        const g = gates.get(uk);
        const res = g ? await runTx(g, (tx) => reconcileRequestTx(tx, g, r.id, r.departureId)) : null;
        if (!res) fail(r, "UNIT_NOT_TRIPS");
        else if (res.ok) out.reconciled += res.value;
        else fail(r, res.code);
      } catch (e) {
        fail(r, capCodeOf(e));
      }
    }
  }
  if (rowFails.length) {
    // A1.4a2 P6: ครั้งเดียวต่อ (คำขอ, วันของ now) แบบงานคืน (H9 · J3) — ตัดแถวที่รายงานแล้ววันนี้
    const seen = await prisma.opsEvent.findMany({
      where: { source: "trips.jobs", message: { startsWith: "agency.requestsExpire" }, detail: { contains: `@${day}` } },
      select: { detail: true },
    });
    const known = seen.map((x) => x.detail ?? "").join("\n");
    const fresh = rowFails.filter((f) => !known.includes(`"${f.key}"`));
    for (const chunk of reportChunks(fresh)) await reportFailures("agency.requestsExpire", chunk);
  }
  const failed = tally.list();
  if (out.reconciled > 0) await logOps("WARN", "trips.jobs", `agency.requestsExpire: ปิดคำขอค้าง ${out.reconciled} ใบ (hold ไม่ ACTIVE แต่คำขอยัง PENDING · I9)`, { detail: JSON.stringify({ reconciled: out.reconciled }) });
  return { ...out, failed };
}
// ── /A1.4 quota ──

// ── T0.7 money ──
// TRIPS T0.7 ▸ งาน trips.paymentDue (ใบสั่ง T0.7 §13 · CC :926) — อ่านไม่ล็อกข้ามร้านด้วย prisma ดิบ (ดัชนี TripPaymentDue_status_dueAt_idx · หน้าละ 200 · keyset)
//   แล้วเขียนต่อร้านผ่าน money.ts (tenantDb · ต่องวดหนึ่ง tx) · AUTO_RELEASE = ยื่นคำขอคืนเงิน SYSTEM ผ่าน refund.ts (ไม่บันทึกโอนคืน/ไม่ปล่อยที่เอง) ◂
type PayDueRow = { id: string; tenantId: string; unitId: string; bookingId: string; productId: string; dueAt: Date; amountSatang: number; paidSatang: number; channel: string; travelDate: Date };
/** ขอบเขตการเตือนล่วงหน้า (T16 สูงสุด 365 วันตามสคีมาค่าตั้ง + 1 · ค่าทางเทคนิคของการสแกน ไม่ใช่ตัวเลขธุรกิจ) */
const REMINDER_HORIZON_MS = 366 * 86_400_000;
const K_REMINDER_DAYS = "trips.pay.reminderDaysBefore"; // T16 (ค่าปัจจุบันของหน่วย/สินค้า · นโยบาย ไม่ใช่ยอด)
const K_AUTO_APPROVE = "trips.cancel.autoApproveUpTo"; // X12 (ค่าปัจจุบันของหน่วย)
/** ผ่อนผัน X11 จาก snapshot ในรูป SQL (คีย์ไม่ได้จด/ไม่ใช่จำนวนเต็ม ⇒ 0 — ธุรกรรมต่องวดตัดสินซ้ำจาก snapshot อีกครั้ง) */
const GRACE_SQL = Prisma.sql`(CASE WHEN (b."policySnapshot"->'policy'->'trips'->'values'->>'trips.pay.overdueGraceHours') ~ '^[0-9]+$'
  THEN (b."policySnapshot"->'policy'->'trips'->'values'->>'trips.pay.overdueGraceHours')::int ELSE 0 END)`;
/** การจองที่ยังค้างจ่ายและไม่มีคำขอคืนเงินเปิด (ดัชนี TripRefundRequest_bookingId_idx ในเงื่อนไข NOT EXISTS) */
const LIVE_BOOKING_SQL = Prisma.sql`b."status" IN ('CONFIRMED', 'PART_PAID')
  AND NOT EXISTS (SELECT 1 FROM "TripRefundRequest" r WHERE r."bookingId" = b."id" AND r."tenantId" = b."tenantId" AND r."status" IN ('REQUESTED', 'QUOTED', 'APPROVED', 'EXECUTING', 'FAILED'))
  AND NOT EXISTS (SELECT 1 FROM "TripDeparture" x WHERE x."id" = b."departureId" AND x."tenantId" = b."tenantId" AND x."cancelKind" IS NOT NULL)`; // T1.6a1 §6 ▸ รอบที่ร้านยกเลิก: ไม่เตือน/ไม่ OVERDUE/ไม่ AUTO_RELEASE ◂
type DueCursor = { at: string; id: string } | null;
/** เพดานการลองยื่น AUTO_RELEASE ซ้ำต่อรอบงาน (มติ r2 W5 · ค่าทางเทคนิค ไม่ใช่ตัวเลขธุรกิจ) */
const AUTO_RELEASE_RETRY_CAP = 50;
/** T17 จาก snapshot ในรูป SQL */
const ACTION_SQL = Prisma.sql`(b."policySnapshot"->'policy'->'trips'->'values'->>'trips.pay.overdueAction')`;
/**
 * งาน trips.paymentDue (มติ r1 V1 · r2 W5 W8 W9) — สามคิว แต่ละคิวมี cursor (dueAt, id) · หน้าละ 200 · ทุกรอบของลูปทำหน้าเตือนก่อนแล้วจึงหน้าเลยกำหนด (คิวหนึ่งไม่กินอีกคิว):
 *   เตือน: งวด OPEN/PARTLY_PAID ที่ now < dueAt ≤ now + 366 วัน ⇒ trips.payment.due_soon ของ d ที่เล็กที่สุดใน T16 ที่ dueAt − d วัน ≤ now
 *     (คีย์ <dueId>:<d> · ตรวจคีย์ที่มีแล้วในคำสั่งเดียวก่อนเขียน) — ไม่มีธุรกรรม/ไม่ล็อก
 *   เลยกำหนด: งวด OPEN/PARTLY_PAID ที่ dueAt + X11 ≤ now ⇒ markTripDueOverdue (ต่องวดหนึ่ง tx) · รอบที่เปลี่ยนเป็น OVERDUE + T17 AUTO_RELEASE ⇒ ยื่นคำขอใต้ SAVEPOINT
 *   ลองยื่นซ้ำ (เพดาน AUTO_RELEASE_RETRY_CAP ต่อรอบ · หลังสองคิวแรก): งวด OVERDUE + AUTO_RELEASE ที่ยังไม่มีคำขอของงวดนั้น (คีย์ refund:<booking>:sys:trips.paymentDue:due_<due>@<unit>)
 * ทุกคิวข้ามการจองที่ไม่ค้างจ่าย (HOLD ใช้เวลาของ hold · CANCELLED/EXPIRED/PAID) และการจองที่มีคำขอคืนเงินเปิด
 * คืน more = { reminders, overdue } — true เมื่อหยุดเพราะ signal/deadline ทั้งที่คิวยังไม่หมด · ล้มรายแถว = นับใน failed ไม่หยุดงาน
 */
export async function runPaymentDue(
  now: Date,
  opts?: CapacityJobOpts,
): Promise<{ reminders: number; overdue: number; autoReleased: number; failed: CapacityJobFailure[]; more: { reminders: boolean; overdue: boolean; retry: boolean } }> {
  const out = { reminders: 0, overdue: 0, autoReleased: 0 };
  const tally = new FailureTally();
  const gates = new Map<string, Gate | null>();
  const daysOf = new Map<string, number[]>();
  const autoOf = new Map<string, number>();
  const iso = now.toISOString();
  const horizon = new Date(now.getTime() + REMINDER_HORIZON_MS).toISOString();
  const tenantFilter = opts?.tenantIds ? Prisma.sql`AND d."tenantId" = ANY(${opts.tenantIds}::text[])` : Prisma.empty;
  const afterOf = (cur: DueCursor) => (cur ? Prisma.sql`AND (d."dueAt", d."id") > (${cur.at}::timestamp, ${cur.id})` : Prisma.empty);
  const gateFor = async (d: PayDueRow): Promise<Gate | null> => {
    const uk = `${d.tenantId}|${d.unitId}`;
    if (!gates.has(uk)) gates.set(uk, await jobGate(d.tenantId, d.unitId));
    const g = gates.get(uk) ?? null;
    if (!g) tally.add(d.tenantId, d.unitId, "UNIT_NOT_TRIPS");
    return g;
  };
  const autoFor = async (g: Gate): Promise<number> => {
    if (!autoOf.has(g.unitId)) {
      const r = await resolveSettings({ tenantId: g.tenantId }, [K_AUTO_APPROVE], { unitId: g.unitId }, now);
      const v = r[K_AUTO_APPROVE]?.value;
      autoOf.set(g.unitId, typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : 0);
    }
    return autoOf.get(g.unitId) ?? 0;
  };
  const autoReleaseFor = (g: Gate, auto: number): AutoReleaseInTx => {
    const sysCtx = { tenantId: g.tenantId, unitId: g.unitId, channel: "COUNTER", actor: { kind: "SYSTEM", job: "trips.paymentDue" }, now };
    return (tx, b, dueId) => autoReleaseOverdueInTx(tx, sysCtx, b, dueId, auto);
  };
  const page = (statuses: Prisma.Sql, where: Prisma.Sql, cur: DueCursor, limit: number) => prisma.$queryRaw<PayDueRow[]>`
    SELECT d."id", d."tenantId", d."unitId", d."bookingId", b."productId", d."dueAt", d."amountSatang", d."paidSatang", b."channel", b."travelDate"
    FROM "TripPaymentDue" d JOIN "TripBooking" b ON b."id" = d."bookingId" AND b."tenantId" = d."tenantId"
    WHERE d."status" IN (${statuses}) AND ${where} AND ${LIVE_BOOKING_SQL} ${tenantFilter} ${afterOf(cur)}
    ORDER BY d."dueAt", d."id" LIMIT ${limit}`;
  const OPEN = Prisma.sql`'OPEN', 'PARTLY_PAID'`;
  const nextCursor = (rows: PayDueRow[]): DueCursor => {
    const last = rows[rows.length - 1];
    return last ? { at: new Date(last.dueAt).toISOString(), id: last.id } : null;
  };
  let remCur: DueCursor = null;
  let ovCur: DueCursor = null;
  let remDone = false;
  let ovDone = false;
  /** งวดที่เปลี่ยนเป็น OVERDUE ในรอบงานนี้ — ไม่เข้าคิวลองยื่นซ้ำของรอบเดียวกัน (มติ r3 ข้อ 1: ลองซ้ำเฉพาะรอบถัดไป) */
  const flipped: string[] = [];
  while (!stopped(opts) && !(remDone && ovDone)) {
    // คิวเตือนก่อน (มติ r2 W5)
    if (!remDone) {
      const rows = await page(OPEN, Prisma.sql`d."dueAt" > ${iso}::timestamp AND d."dueAt" <= ${horizon}::timestamp`, remCur, SWEEP_PAGE_SIZE);
      // มติ r3 ข้อ 2: คิว "หมด" เมื่อหน้าสุดท้ายถูกทำครบทุกแถวเท่านั้น
      const lastPage = rows.length < SWEEP_PAGE_SIZE;
      let complete = true;
      remCur = nextCursor(rows) ?? remCur;
      const byUnit = new Map<string, { g: Gate; items: { due: PayDueRow; d: number }[] }>();
      for (const d of rows) {
        if (stopped(opts)) {
          complete = false;
          break;
        }
        try {
          const g = await gateFor(d);
          if (!g) continue;
          const pk = `${d.tenantId}|${d.unitId}|${d.productId}`;
          if (!daysOf.has(pk)) {
            const r = await resolveSettings({ tenantId: d.tenantId }, [K_REMINDER_DAYS], { unitId: d.unitId, productId: d.productId }, now);
            const v = r[K_REMINDER_DAYS]?.value;
            daysOf.set(pk, Array.isArray(v) ? v.filter((x): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0) : []);
          }
          const day = reminderDayOf(d.dueAt, daysOf.get(pk) ?? [], now);
          if (day === null) continue;
          const uk = `${d.tenantId}|${d.unitId}`;
          const grp = byUnit.get(uk) ?? { g, items: [] };
          grp.items.push({ due: d, d: day });
          byUnit.set(uk, grp);
        } catch (e) {
          tally.add(d.tenantId, d.unitId, capCodeOf(e));
        }
      }
      for (const grp of byUnit.values()) {
        try {
          out.reminders += await emitDueReminders(grp.g, grp.items);
        } catch (e) {
          tally.add(grp.g.tenantId, grp.g.unitId, capCodeOf(e), grp.items.length);
        }
      }
      if (lastPage && complete) remDone = true;
    }
    if (!ovDone && !stopped(opts)) {
      // TRIPS T1.10c V3 ▸ การจองนำเข้า (IMPORT) เข้าคิวเลยกำหนดเฉพาะหลังวันเดินทาง (วันเดินทาง < วันนี้เวลาร้าน · กรองหยาบใน SQL แล้วตัดสินด้วยเขตเวลาของหน่วยข้างล่าง) ◂
      const rows = await page(OPEN, Prisma.sql`d."dueAt" <= ${iso}::timestamp AND d."dueAt" + make_interval(hours => ${GRACE_SQL}) <= ${iso}::timestamp AND (b."channel" <> 'IMPORT' OR b."travelDate" <= (${iso}::timestamp)::date)`, ovCur, SWEEP_PAGE_SIZE);
      const lastPage = rows.length < SWEEP_PAGE_SIZE;
      let complete = true;
      ovCur = nextCursor(rows) ?? ovCur;
      for (const d of rows) {
        if (stopped(opts)) {
          complete = false;
          break;
        }
        try {
          const g = await gateFor(d);
          if (!g) continue;
          // TRIPS T1.10c V3 ▸ IMPORT: ยังไม่ถึงวันหลังวันเดินทาง (เวลาร้าน) ⇒ ไม่ OVERDUE · เลยแล้ว ⇒ OVERDUE แต่ไม่ปล่อยที่อัตโนมัติ (ไม่ส่งตัวยื่น) ◂
          const imported = d.channel === "IMPORT";
          if (imported && new Date(d.travelDate).toISOString().slice(0, 10) >= utcToLocal(g.tz, now).ymd) continue;
          const ov = await markTripDueOverdue(g, { id: d.id, bookingId: d.bookingId }, now, imported ? undefined : autoReleaseFor(g, await autoFor(g)));
          if (!ov.ok) {
            tally.add(d.tenantId, d.unitId, ov.code);
            continue;
          }
          if (ov.value.overdue) {
            out.overdue++;
            flipped.push(d.id);
          }
          if (ov.value.autoReleased) out.autoReleased++;
          if (ov.value.autoReleaseFailed) tally.add(d.tenantId, d.unitId, `AUTO_RELEASE_${ov.value.autoReleaseFailed}`);
        } catch (e) {
          tally.add(d.tenantId, d.unitId, capCodeOf(e));
        }
      }
      if (lastPage && complete) ovDone = true;
    }
  }
  // ลองยื่น AUTO_RELEASE ซ้ำ (เพดานต่อรอบ · มติ r2 W5) — ไม่รวมงวดที่เพิ่งเปลี่ยนเป็น OVERDUE ในรอบนี้ (มติ r3 ข้อ 1)
  let retryMore = true;
  if (!stopped(opts)) {
    const keySql = Prisma.sql`'refund:' || b."id" || ':sys:trips.paymentDue:due_' || d."id" || '@' || d."unitId"`;
    const rows = await page(
      Prisma.sql`'OVERDUE'`,
      Prisma.sql`d."paidSatang" < d."amountSatang" AND ${ACTION_SQL} = 'AUTO_RELEASE' AND b."channel" <> 'IMPORT' /* TRIPS T1.10c V3 ▸ การจองนำเข้าไม่ปล่อยที่อัตโนมัติ ◂ */
        AND NOT EXISTS (SELECT 1 FROM "TripRefundRequest" x WHERE x."tenantId" = d."tenantId" AND x."idempotencyKey" = ${keySql})
        AND NOT EXISTS (SELECT 1 FROM "TripDepartureCancelOutcome" o WHERE o."bookingId" = b."id" AND o."tenantId" = b."tenantId" AND o."choice" = 'MOVED') /* TRIPS T1.6a2 D1 ▸ การจองที่ร้านย้ายรอบให้ไม่ AUTO_RELEASE (money.ts) ⇒ ไม่เข้าคิว ไม่บังงวดของการจองปกติ ◂ */
        AND NOT (d."id" = ANY(${flipped}::text[]))`,
      null,
      AUTO_RELEASE_RETRY_CAP,
    );
    let complete = true;
    for (const d of rows) {
      if (stopped(opts)) {
        complete = false;
        break;
      }
      try {
        const g = await gateFor(d);
        if (!g) continue;
        const r = await retryTripAutoRelease(g, { id: d.id, bookingId: d.bookingId }, autoReleaseFor(g, await autoFor(g)));
        if (!r.ok) tally.add(d.tenantId, d.unitId, `AUTO_RELEASE_${r.code}`);
        else if (r.value) out.autoReleased++;
      } catch (e) {
        tally.add(d.tenantId, d.unitId, capCodeOf(e));
      }
    }
    // เพดานตัด (ได้ครบ CAP แถว) หรือ deadline ตัดกลางทาง ⇒ ยังมีงานเหลือ
    retryMore = !complete || rows.length >= AUTO_RELEASE_RETRY_CAP;
  }
  const failed = tally.list();
  await reportFailures("trips.paymentDue", failed);
  return { ...out, failed, more: { reminders: !remDone, overdue: !ovDone, retry: retryMore } };
}
// ── /T0.7 money ──
// ── T0.8 pdpa ──
// ใบสั่ง ledger/trips-briefs/T0.8.md §7 · CC §A.4 :114 · §J.2 :931 · §D.4 ข้อ 5 — สแกนข้ามร้านแบบอ่านอย่างเดียวด้วย prisma ดิบ (หาหน่วยที่มีของครบกำหนด)
// แล้วเขียนผ่าน pdpa.ts (tenantDb · ต่อหน่วย) เท่านั้น · ล้มต่อหน่วย = จดรหัสสั้นใน failed แล้วไปต่อ · เคารพ signal/deadline ก่อนเริ่มหน่วยถัดไป
// r3 X4: ตัวจัดตารางไม่มีทาง "ขอรอบเร็วขึ้น" ⇒ ลงทะเบียนรายชั่วโมง (minute-jobs.ts) · งานเดิมทำซ้ำได้ (idempotent) · ยังเหลือ = value.more (รอบถัดไปทำต่อ)
import { purgeTripPersonalDataForUnit } from "./pdpa";
import type { SellResult } from "@/lib/core/sellable";
export type PdpaPurgeResult = { units: number; documents: number; passengerStages: number; bookers: number; more: boolean; failed: TripJobFailure[] };
/** ผลเป็น SellResult (รูปเดียวกับบริการของใบ · ข้อสอบ RT อ่าน value) — ล้มต่อหน่วยไม่ทำให้ทั้งงานล้ม (อยู่ใน value.failed) */
export type PdpaPurgeOpts = TripJobOpts & { deadline?: number; limitPerUnit?: number; storage?: { del?: (path: string) => Promise<number> } };
export async function runPdpaPurge(
  now: Date,
  opts?: PdpaPurgeOpts,
): Promise<SellResult<PdpaPurgeResult>> {
  const out: PdpaPurgeResult = { units: 0, documents: 0, passengerStages: 0, bookers: 0, more: false, failed: [] };
  const iso = now.toISOString();
  const tf = (col: string) => (opts?.tenantIds ? Prisma.sql`AND ${Prisma.raw(col)} = ANY(${opts.tenantIds}::text[])` : Prisma.empty);
  // r3 X3: หน่วยที่มีงาน = (ก) ไฟล์ครบกำหนด (ข) แถวผู้เดินทางครบกำหนด (ค) ผู้จองหมดเวลาไม่มีเงิน (ง) วัตถุที่ทำเครื่องหมายแล้วแต่ยังไม่ยืนยันว่าหาย
  //   (จ) รอบเลื่อนเร็วขึ้น: retE ที่เก็บ > วันจบตามเวลาหน่วยปัจจุบัน (เขตเวลาที่ Postgres ไม่รู้จัก ⇒ Asia/Bangkok) (ฉ) คำขอ ERASE ที่ IN_PROGRESS
  //   ดัชนี: (ก)(ง) TripDocument_retainUntil_deletedAt_idx (retainUntil ≤ now · แถวที่ทำเครื่องหมายมี retainUntil ≤ เวลาทำเครื่องหมาย) · (ข) TripPassenger_retainUntil_idx ·
  //   (ค) TripBooking_tenantId_unitId_status_travelDate_idx (มีตัวกรองร้าน) · (จ) TripPassenger_retainUntil_idx (IS NOT NULL) / TripDocument_retainUntil_deletedAt_idx + PK ของการจอง/รอบ ·
  //   (ฉ) TripPdpaRequest_tenantId_status_dueAt_idx (มีตัวกรองร้าน)
  //   (ช · r4 F1) การจองที่ลบผู้จองแล้วแต่ยังไม่มี event BOOKER (ผู้เดินทางยังค้าง หรือขั้นปิดงานล้ม) — TripBooking_tenantId_unitId_status_travelDate_idx + OutboxEvent unique (tenantId, idempotencyKey)
  //   (ซ · r5) คำขอ ERASE ที่ RECEIVED/IN_PROGRESS เลย dueAt — พาหน่วยไปถึงขั้นแจ้ง ops ใน pdpa.ts เท่านั้น (งานไม่แตะคำขอ RECEIVED · คนเท่านั้นที่ย้ายสถานะ) ·
  //     ดัชนี TripPdpaRequest_tenantId_status_dueAt_idx (status IN + dueAt เป็นช่วง · ใช้ได้เต็มเมื่อมีตัวกรองร้าน) · ไม่มีตัวกรองร้าน = ไม่มีดัชนีนำด้วย (status, dueAt)
  //     ⇒ อ่านทั้งตารางคำขอ (ตารางเล็ก: 1 แถวต่อคำขอของเจ้าของข้อมูล · ผล DISTINCT ต่อหน่วย) — หนี้ดัชนีจดใน ledger/wo-notes/trips-T0.8.md r5
  // r3 X4: ลำดับหน่วยหมุนทุกชั่วโมง (md5(unitId ‖ ช่วง) แบบงานรายการรอ T0.4) · แต่ละหน่วยได้ส่วนแบ่งเวลาที่เหลือ
  const bucket = String(Math.floor(now.getTime() / 3_600_000));
  const units = await prisma.$queryRaw<{ tenantId: string; unitId: string }[]>`
    WITH tz AS (
      SELECT bu."id", CASE WHEN n."name" IS NOT NULL THEN n."name" ELSE 'Asia/Bangkok' END AS "tz"
      FROM "BusinessUnit" bu LEFT JOIN pg_timezone_names n ON n."name" = bu."settings"->>'timezone'
      WHERE bu."type"::text = 'TRIPS' ${tf(`bu."tenantId"`)}
    )
    SELECT x."tenantId", x."unitId" FROM (
      SELECT "tenantId", "unitId" FROM "TripDocument" WHERE "deletedAt" IS NULL AND "retainUntil" <= ${iso}::timestamp ${tf(`"tenantId"`)}
      UNION SELECT "tenantId", "unitId" FROM "TripPassenger" WHERE "retainUntil" <= ${iso}::timestamp ${tf(`"tenantId"`)}
      UNION SELECT "tenantId", "unitId" FROM "TripBooking" WHERE "status" = 'EXPIRED' AND "piiPurgedAt" IS NULL AND "paidSatang" = 0 ${tf(`"tenantId"`)}
      UNION SELECT "tenantId", "unitId" FROM "TripDocument" WHERE "retainUntil" <= ${iso}::timestamp AND "deletedAt" IS NOT NULL
        AND ("consent"->'objDel') IS DISTINCT FROM 'true'::jsonb ${tf(`"tenantId"`)}
      UNION SELECT p."tenantId", p."unitId" FROM "TripPassenger" p JOIN tz ON tz."id" = p."unitId"
        JOIN "TripBooking" b ON b."id" = p."bookingId" AND b."tenantId" = p."tenantId" JOIN "TripDeparture" d ON d."id" = b."departureId" AND d."tenantId" = b."tenantId"
        WHERE p."retainUntil" IS NOT NULL AND (p."answers"->>'retE') > ((((d."endsAt") AT TIME ZONE 'UTC') AT TIME ZONE tz."tz")::date)::text ${tf(`p."tenantId"`)}
      UNION SELECT doc."tenantId", doc."unitId" FROM "TripDocument" doc JOIN tz ON tz."id" = doc."unitId"
        JOIN "TripPassenger" p ON p."id" = doc."passengerId" AND p."tenantId" = doc."tenantId"
        JOIN "TripBooking" b ON b."id" = p."bookingId" AND b."tenantId" = p."tenantId" JOIN "TripDeparture" d ON d."id" = b."departureId" AND d."tenantId" = b."tenantId"
        WHERE doc."deletedAt" IS NULL AND (doc."consent"->>'retE') > ((((d."endsAt") AT TIME ZONE 'UTC') AT TIME ZONE tz."tz")::date)::text ${tf(`doc."tenantId"`)}
      UNION SELECT "tenantId", "unitId" FROM "TripPdpaRequest" WHERE "kind" = 'ERASE' AND "status" = 'IN_PROGRESS' ${tf(`"tenantId"`)}
      UNION SELECT "tenantId", "unitId" FROM "TripPdpaRequest" WHERE "kind" = 'ERASE' AND "status" IN ('RECEIVED', 'IN_PROGRESS') AND "dueAt" < ${iso}::timestamp ${tf(`"tenantId"`)}
      UNION SELECT u."tenantId", u."unitId" FROM "TripUnit" u JOIN "TripDeparture" d ON d."id" = u."departureId" AND d."tenantId" = u."tenantId" WHERE u."shareSex" IS NOT NULL AND d."endsAt" <= ${iso}::timestamp ${tf(`u."tenantId"`)}
      UNION SELECT b."tenantId", b."unitId" FROM "TripBooking" b WHERE b."status" = 'EXPIRED' AND b."piiPurgedAt" IS NOT NULL ${tf(`b."tenantId"`)}
        AND NOT EXISTS (SELECT 1 FROM "OutboxEvent" o WHERE o."tenantId" = b."tenantId" AND o."idempotencyKey" = 'trips.document.purged:booking:' || b."id")
    ) x ORDER BY md5(x."unitId" || ${bucket}), x."tenantId", x."unitId"`;
  // เพดานต่อหน่วยต่อขั้นต่อรอบงาน (ชุดละ ≤ 200 วนต่อในรอบเดียวกัน · r1 P8) — ค่าเริ่ม 2,000
  const limit = Number.isInteger(opts?.limitPerUnit) && (opts?.limitPerUnit ?? 0) >= 1 ? Math.min(2000, opts?.limitPerUnit ?? 2000) : 2000;
  for (let k = 0; k < units.length; k++) {
    const u = units[k];
    if (!u) continue;
    if (opts?.signal?.aborted || (typeof opts?.deadline === "number" && Date.now() >= opts.deadline)) {
      out.more = true;
      break;
    }
    try {
      const g = await systemGate(u.tenantId, u.unitId);
      if (!g) continue;
      // ส่วนแบ่งเวลา: เวลาที่เหลือ ÷ หน่วยที่เหลือ (อย่างน้อย 2 วิ · ไม่เกิน deadline รวม)
      const unitDeadline = typeof opts?.deadline === "number" ? Math.min(opts.deadline, Date.now() + Math.max(2000, (opts.deadline - Date.now()) / (units.length - k))) : undefined;
      const r = await purgeTripPersonalDataForUnit({ tenantId: u.tenantId, unitId: u.unitId, now, limit, ...(unitDeadline !== undefined ? { deadline: unitDeadline } : {}), ...(opts?.storage ? { storage: opts.storage } : {}) });
      out.units++;
      out.documents += r.documents;
      out.passengerStages += r.passengerStages;
      out.bookers += r.bookers;
      out.more = out.more || r.more;
      for (const f of r.failed) out.failed.push({ tenantId: f.tenantId, unitId: f.unitId, code: f.code });
    } catch (e) {
      out.failed.push({ tenantId: u.tenantId, unitId: u.unitId, code: errorCodeOf(e) });
    }
  }
  await reportFailures("trips.pdpaPurge", out.failed);
  return { ok: true, value: out };
}
// ── /T0.8 pdpa ──
// ── T1.8a customer messages ──
// TRIPS T1.8a ▸ งาน trips.customerMessages (ใบสั่ง T1.8 §4.6 · ทุก 15 นาที) — prisma ดิบอ่านหน่วย TRIPS ข้ามร้านอย่างเดียว (หาร้าน/หน่วย "ก่อนรู้ร้าน")
//   ต่อร้าน: ค่าตั้งคิวรีเดียวทุกหน่วย (T69 + เวลาเงียบ) · หน่วยในเวลาเงียบ ⇒ ข้าม · เตือนวันก่อนเดินทาง (≥ 17:00 เวลาหน่วย) · ลองซ้ำจาก OutboxEvent (R10)
//   หมุนลำดับร้านตามนาที · เคารพ signal/deadline (more = หยุดก่อนครบ) · ล้มรายร้าน/หน่วย ⇒ failed (รหัสสั้น) แล้วไปต่อ ◂
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** รอบของงาน trips.customerMessages (minute-jobs ลงทะเบียนทุก 15 นาที) — ตัวนับรอบ = floor(now / 15 นาที) ใช้หมุนลำดับร้าน (V2) */
export const CUSTOMER_MESSAGES_EVERY_MIN = 15;
/** rows (W5) = แถว log ที่งานเขียนในรอบนี้ แยกตามสถานะ (SENT · NO_CHANNEL · SKIPPED_QUIET · FAILED · QUOTA · SKIPPED_PRECHECK_* …) */
export type CustomerMessagesResult = { units: number; reminder: number; retried: number; rows: Record<string, number>; failed: CapacityJobFailure[]; more: boolean };
export async function runCustomerMessages(now: Date, opts?: CapacityJobOpts): Promise<CustomerMessagesResult> {
  const out = { units: 0, reminder: 0, retried: 0, rows: {} as Record<string, number> };
  const addRows = (rows: Record<string, number>) => {
    for (const [st, n] of Object.entries(rows)) out.rows[st] = (out.rows[st] ?? 0) + n;
  };
  const tally = new FailureTally();
  let more = false;
  const scoped = Array.isArray(opts?.tenantIds);
  const ids = scoped ? (opts!.tenantIds as unknown[]).filter((x): x is string => typeof x === "string" && !!x) : [];
  if (scoped && !ids.length) return { ...out, failed: [], more };
  const units = await prisma.businessUnit.findMany({
    where: { type: "TRIPS", status: "ACTIVE", ...(scoped ? { tenantId: { in: ids } } : {}) },
    select: { id: true, tenantId: true, settings: true },
    orderBy: [{ tenantId: "asc" }, { id: "asc" }],
  });
  const byTenant = new Map<string, typeof units>();
  for (const u of units) byTenant.set(u.tenantId, [...(byTenant.get(u.tenantId) ?? []), u]);
  const tenants = [...byTenant.keys()];
  // V2: หมุนด้วยตัวนับรอบของงาน (ไม่ใช่นาที — งานรันทุก 15 นาที ⇒ นาที % จำนวนร้าน อาจค้างที่เดิม) ⇒ ร้านท้ายแถวได้คิวเมื่องบหมด
  const round = Math.floor(now.getTime() / (CUSTOMER_MESSAGES_EVERY_MIN * 60_000));
  const shift = tenants.length ? round % tenants.length : 0;
  const ctl = { signal: opts?.signal, deadline: opts?.deadline };
  for (const tenantId of [...tenants.slice(shift), ...tenants.slice(0, shift)]) {
    if (tripsOutOfBudget(ctl)) {
      more = true;
      break;
    }
    const list = byTenant.get(tenantId) ?? [];
    try {
      // มติ T2 ▸ สวิตช์ T69 ชั้นหน่วย·สินค้า (ชั้นสินค้าชนะ): สินค้าของหน่วย 1 คิวรี + ค่าตั้งหน่วยและสินค้าทั้งร้านใน resolveSettingsMany ครั้งเดียว (ไม่อ่านต่อการจอง)
      const prods = await prisma.tripProduct.findMany({ where: { tenantId, unitId: { in: list.map((u) => u.id) } }, select: { id: true, unitId: true }, orderBy: { id: "asc" } });
      const refs = [...list.map((u) => ({ unitId: u.id })), ...prods.map((p) => ({ unitId: p.unitId, productId: p.id }))];
      const res = await resolveSettingsMany({ tenantId }, ["trips.msg.enabled", "messaging.quietHours"], refs);
      const kindsIn = (s: (typeof res)[number] | undefined): string[] => {
        const en = s?.["trips.msg.enabled"]?.value;
        return isRecord(en) ? TRIPS_MSG_KINDS_A.filter((k) => en[k] === true) : [];
      };
      const prodOn = new Map(prods.map((p, ix) => [p.id, { unitId: p.unitId, on: kindsIn(res[list.length + ix]) }]));
      const open = new Map<string, string[]>();
      const anyOn = new Map<string, string[]>(); // ชนิดที่เปิดที่ใดที่หนึ่งในหน่วย (หน่วย ∪ สินค้า)
      const quotaUnits = new Set<string>(); // V4: หน่วยที่โควตา OA เต็มในรอบนี้ ⇒ ไม่ส่งต่อ
      for (const [ix, u] of list.entries()) {
        out.units++;
        const s = res[ix] ?? {};
        const q = s["messaging.quietHours"]?.value;
        if (isRecord(q) && typeof q.start === "string" && typeof q.end === "string" && inQuietWindow(now, q.start, q.end)) continue;
        open.set(u.id, kindsIn(s));
        anyOn.set(u.id, [...new Set([...kindsIn(s), ...prods.filter((p) => p.unitId === u.id).flatMap((p) => prodOn.get(p.id)!.on)])]);
      }
      // ชนิดที่มีผล — หน่วยในเวลาเงียบ ⇒ ไม่มี · ไม่ระบุสินค้า ⇒ anyOn · สินค้าที่ไม่รู้จัก ⇒ ค่าชั้นหน่วย
      const kindsOf = (unitId: string, productId?: string): readonly string[] => {
        const p = productId === undefined ? undefined : prodOn.get(productId);
        return productId === undefined ? (anyOn.get(unitId) ?? []) : p && p.unitId === unitId && open.has(unitId) ? p.on : (open.get(unitId) ?? []);
      };
      for (const u of list) {
        // สแกนเตือนเมื่อหน่วยหรือสินค้าอย่างน้อยหนึ่งตัวของหน่วยเปิด reminder1Day
        if (!kindsOf(u.id).includes("reminder1Day") || tripsOutOfBudget(ctl)) continue;
        try {
          const r = await tripsReminderScan({ tenantId, unitId: u.id }, isRecord(u.settings) ? u.settings.timezone : null, now, ctl, (productId) => kindsOf(u.id, productId).includes("reminder1Day"));
          out.reminder += r.sent;
          addRows(r.rows);
          more = more || r.more;
          if (r.quota) quotaUnits.add(u.id);
          if (r.failed) tally.add(tenantId, u.id, "SEND_FAILED", r.failed);
        } catch (e) {
          tally.add(tenantId, u.id, errorCodeOf(e));
        }
      }
      const retryOn = (k: readonly string[]) => k.includes("confirmation") || k.includes("paymentDue");
      if ([...anyOn.values()].some(retryOn) && !tripsOutOfBudget(ctl)) {
        const r = await tripsRetryScan(tenantId, kindsOf, now, ctl, quotaUnits);
        out.retried += r.sent;
        addRows(r.rows);
        more = more || r.more;
        if (r.failed) tally.add(tenantId, "", "SEND_FAILED", r.failed);
      }
    } catch (e) {
      tally.add(tenantId, "", errorCodeOf(e));
    }
  }
  const failed = tally.list();
  await reportFailures("trips.customerMessages", failed);
  return { ...out, failed, more };
}
// ── /T1.8a customer messages ──
// ── T1.6b1 departure cancel default ──
// TRIPS T1.6b1 ▸ งาน trips.departureCancelDefault (ใบ T1.6b §1 · ทุก 15 นาที): แถวผล PENDING ของรอบที่ร้านยกเลิกที่เลยเส้นตาย ⇒ มีเงิน = ยื่นคืนเต็ม (SYSTEM) · ไม่มีเงิน = ปิด
//   prisma ดิบอ่านข้ามร้านอย่างเดียว (ร้านที่มีแถวเลยเส้นตาย · ชุดที่เลือก · นับแถวที่ไม่ยื่น) · เขียนต่อการจองผ่าน cancel-departure.ts (tenantDb · ธุรกรรมของตัวเองต่อการจอง)
//   เงื่อนไขข้ามอยู่ใน SQL (defaultEligibleSql · M1) ⇒ แถวข้ามไม่อยู่ในชุด ไม่ใช่ failed ไม่ถูกรายงานซ้ำ · นับแยกใน held (ภาพ ณ เวลานั้น · A15)
//   หมุนลำดับร้านตามรอบงาน 15 นาที (V2) · เพดานการจองที่ลงมือต่อร้านต่อรอบ (perTenant · ค่าเริ่ม 100) · keyset (เส้นตาย, การจอง) หน้าละ 200 · เคารพ signal/deadline (more) · ไม่ throw ◂
import { defaultEligibleSql, defaultResolveOne } from "./cancel-departure";
export type DepartureCancelHeldReason = "AGENCY_HELD" | "CURRENCY" | "OPEN_REFUND" | "COOLING" | "CAP" | "ANOMALY";
export type DepartureCancelDefaultOpts = CapacityJobOpts & { perTenant?: number };
export type DepartureCancelDefaultResult = {
  refunds: number;
  refundsAwaitingApproval: number;
  noMoney: number;
  raced: number;
  held: Record<DepartureCancelHeldReason, number>;
  failed: CapacityJobFailure[];
  more: boolean;
};
const DEPARTURE_CANCEL_DEFAULT_JOB = "trips.departureCancelDefault";
/** รอบงาน (minute-jobs ลงทะเบียนทุก 15 นาที) — ตัวนับรอบ = floor(now / 15 นาที) ใช้หมุนลำดับร้าน */
const DEPARTURE_CANCEL_DEFAULT_EVERY_MIN = 15;
/** เพดานการจองที่งานลงมือต่อร้านต่อรอบ (B10 · ค่าทางเทคนิค ไม่ใช่ตัวเลขธุรกิจ) */
const DEPARTURE_CANCEL_DEFAULT_PER_TENANT = 100;
type DefaultRow = { outcomeId: string; unitId: string; bookingId: string; departureId: string; decideBy: Date };
type DefaultFail = { outcomeId: string; tenantId: string; unitId: string; code: string };
/**
 * T1.6b1 M3 ▸ รายงานล้มต่อแถวไม่เกินวันละครั้ง (วัน UTC ของนาฬิกาที่ฉีด): เครื่องหมาย `<outcomeId>@<วัน>` ใน detail ของ OpsEvent ของงาน ·
 * พบแล้วใน 200 รายงานล่าสุดของงาน (≥ 2 วันที่ 96 รอบ/วัน · ไม่อ่านนาฬิกาฐาน · ดัชนี OpsEvent(source, createdAt)) ⇒ ไม่รายงานซ้ำ · ไม่มีข้อมูลบุคคล · ความล้มนอกแถวรายงานทุกครั้ง ◂
 */
async function reportDepartureCancelFailures(now: Date, rows: DefaultFail[], other: CapacityJobFailure[]): Promise<void> {
  const day = Math.floor(now.getTime() / 86_400_000);
  const markOf = (r: DefaultFail) => `${r.outcomeId}@${day}`;
  const marks = [...new Set(rows.map(markOf))];
  const seen = new Set(marks.length ? (await prisma.$queryRaw<{ m: string }[]>`
    WITH recent AS (SELECT e."detail" FROM "OpsEvent" e WHERE e."source" = 'trips.jobs' AND e."message" LIKE ${`${DEPARTURE_CANCEL_DEFAULT_JOB}%`} ORDER BY e."createdAt" DESC LIMIT 200)
    SELECT m FROM unnest(${marks}::text[]) AS m WHERE EXISTS (SELECT 1 FROM recent WHERE strpos(recent."detail", m) > 0)`).map((x) => x.m) : []);
  const fresh = rows.filter((r) => !seen.has(markOf(r)));
  const t = new FailureTally();
  for (const r of fresh) t.add(r.tenantId, r.unitId, r.code);
  const list = [...t.list(), ...other];
  if (!list.length) return;
  const detail = JSON.stringify({ rows: [...new Set(fresh.map(markOf))].slice(0, 60), failed: list.slice(0, 20) });
  await logOps("WARN", "trips.jobs", `${DEPARTURE_CANCEL_DEFAULT_JOB}: ล้ม ${list.length} รายการ`, { detail });
}
export async function runDepartureCancelDefault(now: Date, opts?: DepartureCancelDefaultOpts): Promise<DepartureCancelDefaultResult> {
  const out = { refunds: 0, refundsAwaitingApproval: 0, noMoney: 0, raced: 0 };
  const held: Record<DepartureCancelHeldReason, number> = { AGENCY_HELD: 0, CURRENCY: 0, OPEN_REFUND: 0, COOLING: 0, CAP: 0, ANOMALY: 0 };
  const tally = new FailureTally();
  const fails: DefaultFail[] = [];
  let more = false;
  try {
    const iso = now.toISOString();
    const perTenant = Number.isSafeInteger(opts?.perTenant) && (opts?.perTenant ?? 0) >= 1 ? (opts?.perTenant as number) : DEPARTURE_CANCEL_DEFAULT_PER_TENANT;
    const ids = opts?.tenantIds;
    const tenantFilter = Array.isArray(ids) ? Prisma.sql`AND o."tenantId" = ANY(${ids}::text[])` : Prisma.empty;
    // แถวผลที่เลยเส้นตายแล้วยังไม่มีทางออก (ชุดที่ลงมือ + แถวที่ไม่ยื่น) — ดัชนีบางส่วน TripDeparture_cancelDecideBy_idx
    const overdue = Prisma.sql`o."choice" IN ('PENDING', 'AGENCY_MONEY_HELD') AND d."cancelKind" IS NOT NULL AND d."cancelDecideBy" < ${iso}::timestamp`;
    const tenants = stopped(opts)
      ? []
      : (await prisma.$queryRaw<{ tenantId: string }[]>`
          SELECT DISTINCT o."tenantId" FROM "TripDepartureCancelOutcome" o JOIN "TripDeparture" d ON d."id" = o."departureId" AND d."tenantId" = o."tenantId"
          WHERE ${overdue} ${tenantFilter} ORDER BY o."tenantId"`).map((r) => r.tenantId);
    const round = Math.floor(now.getTime() / (DEPARTURE_CANCEL_DEFAULT_EVERY_MIN * 60_000));
    const shift = tenants.length ? round % tenants.length : 0;
    const gates = new Map<string, Awaited<ReturnType<typeof systemGate>>>();
    if (stopped(opts)) more = true;
    for (const tenantId of [...tenants.slice(shift), ...tenants.slice(0, shift)]) {
      if (stopped(opts)) {
        more = true;
        break;
      }
      let cursor: { at: string; id: string } | null = null;
      let acted = 0;
      let walking = true;
      while (walking) {
        const after: Prisma.Sql = cursor ? Prisma.sql`AND (d."cancelDecideBy", o."bookingId") > (${cursor.at}::timestamp, ${cursor.id})` : Prisma.empty;
        const rows: DefaultRow[] = await prisma.$queryRaw<DefaultRow[]>`
          SELECT o."id" AS "outcomeId", o."unitId", o."bookingId", o."departureId", d."cancelDecideBy" AS "decideBy"
          FROM "TripDepartureCancelOutcome" o JOIN "TripDeparture" d ON d."id" = o."departureId" AND d."tenantId" = o."tenantId"
            JOIN "TripBooking" b ON b."id" = o."bookingId" AND b."tenantId" = o."tenantId"
          WHERE o."tenantId" = ${tenantId} AND ${defaultEligibleSql(now)} ${after}
          ORDER BY d."cancelDecideBy", o."bookingId" LIMIT ${SWEEP_PAGE_SIZE}`;
        walking = rows.length === SWEEP_PAGE_SIZE;
        for (const r of rows) {
          if (stopped(opts) || acted >= perTenant) {
            more = true;
            walking = false;
            break;
          }
          cursor = { at: new Date(r.decideBy).toISOString(), id: r.bookingId };
          // M3 ▸ เพดานนับเฉพาะผลสำเร็จ (REFUND/QUOTED/NO_MONEY) ⇒ แถวล้มถาวรไม่บังแถวปกติของร้านเดียวกัน · ล้มนับใน failed ทุกรอบ · รายงาน ops วันละครั้งต่อแถว ◂
          const fail = (code: string) => {
            tally.add(tenantId, r.unitId, code);
            fails.push({ outcomeId: r.outcomeId, tenantId, unitId: r.unitId, code });
          };
          try {
            if (!gates.has(r.unitId)) gates.set(r.unitId, await systemGate(tenantId, r.unitId));
            const g = gates.get(r.unitId);
            if (!g) {
              fail("UNIT_NOT_TRIPS");
              continue;
            }
            const x = await defaultResolveOne(g, r, now);
            if (x === "REFUND") out.refunds++;
            else if (x === "QUOTED") out.refundsAwaitingApproval++;
            else if (x === "NO_MONEY") out.noMoney++;
            else if (x === "RACED") out.raced++;
            else fail(x.failed);
            if (x === "REFUND" || x === "QUOTED" || x === "NO_MONEY") acted++;
          } catch (e) {
            fail(capCodeOf(e));
          }
        }
        if (walking && acted >= perTenant) {
          more = true;
          walking = false;
        }
      }
      if (stopped(opts)) {
        more = true;
        break;
      }
      // §1.4 แถวที่เลยเส้นตายแต่ไม่ยื่น (นิพจน์เดียวกับชุด · กลับเงื่อนไข) — ต่อร้าน 1 คำสั่ง · ไม่ใช่ failed · ไม่ logOps
      const hs = await prisma.$queryRaw<{ k: string | null; n: number }[]>`
        SELECT ${defaultEligibleSql(now, "held")} AS "k", count(*)::int AS "n"
        FROM "TripDepartureCancelOutcome" o JOIN "TripDeparture" d ON d."id" = o."departureId" AND d."tenantId" = o."tenantId"
          JOIN "TripBooking" b ON b."id" = o."bookingId" AND b."tenantId" = o."tenantId"
        WHERE o."tenantId" = ${tenantId} AND ${overdue} GROUP BY 1`;
      for (const h of hs) if (h.k !== null && h.k in held) held[h.k as DepartureCancelHeldReason] += Number(h.n);
    }
  } catch (e) {
    tally.add("", "", capCodeOf(e));
  }
  const failed = tally.list();
  await reportDepartureCancelFailures(now, fails, failed.filter((f) => f.tenantId === "")).catch(() => undefined);
  return { ...out, held, failed, more };
}
// ── /T1.6b1 departure cancel default ──

// TRIPS A1.5a1 ▸ งาน agency.ledgerReconcile (ใบ A1.5 §5.2 §4.1 §4.4 ฉ · มติ §10 ข้อ 4): ตรวจสมุดเอเจนซี่ อ่านอย่างเดียว ไม่ซ่อม —
//   B1 B2 B3 (นิยามเดียวกับ scripts/trips-agency-invariants.mts) · L1 หัวสมุดร้านอื่น · L11 (ก) แถวร้านอื่น (ข) การจองไม่ใช่ TRIP/ร้าน/เอเจนซี่ไม่ตรง ·
//   L4_BOOKING_SUM ชุด CHARGE ≠ netToShopSatang หรือชนิดซ้ำ (เฉพาะการจองที่มีรายการใน 2 วันล่าสุด) · หน้าละ 200 บัญชี เรียงตาม id จุดเริ่มเลื่อน 200 ต่อวัน
//   (วนรอบถึงจุดเริ่ม · หยุดเพราะ deadline ⇒ ทุกบัญชีถูกตรวจภายใน ⌈N ÷ 200⌉ วัน · มติ §11 R-6) · แถวที่ผิดตรวจซ้ำใต้ FOR SHARE หัวสมุดก่อนรายงาน (ล้ม ⇒ WARN ชื่อบัญชี) ·
//   OpsEvent ERROR ครั้งเดียวต่อ (กฎ, บัญชี[, การจอง], วัน UTC ของ now) ◂
export type AgentLedgerReconcileResult = { ok: true; checked: number; drift: number; failed: number; more: boolean };
type LedgerDrift = { rule: string; tenantId: string; agentAccountId: string; bookingId: string | null };
const CHARGE_SET = ["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP"];
const ledgerDriftSql = (ids: string[], since: string) => Prisma.sql`
  SELECT CASE WHEN b."agentAccountId" IS NULL THEN 'B1' WHEN b."balanceSatang" <> COALESCE(e.s, 0) THEN 'B2' ELSE 'B3' END AS "rule", a."tenantId", a."id" AS "agentAccountId", NULL::text AS "bookingId"
    FROM "AgentAccount" a LEFT JOIN "AgentBalance" b ON b."agentAccountId" = a."id"
    LEFT JOIN (SELECT "agentAccountId", sum("amountSatang")::bigint AS s, max("seq") AS mx, count(*)::int AS n FROM "AgentLedgerEntry" WHERE "agentAccountId" = ANY(${ids}::text[]) GROUP BY 1) e ON e."agentAccountId" = a."id"
   WHERE a."id" = ANY(${ids}::text[]) AND ((b."agentAccountId" IS NULL AND e.n IS NOT NULL) OR b."balanceSatang" <> COALESCE(e.s, 0) OR b."lastSeq" <> COALESCE(e.mx, 0) OR COALESCE(e.n, 0) <> COALESCE(e.mx, 0))
  UNION ALL SELECT 'L1', a."tenantId", a."id", NULL FROM "AgentAccount" a JOIN "AgentBalance" b ON b."agentAccountId" = a."id" WHERE a."id" = ANY(${ids}::text[]) AND b."tenantId" <> a."tenantId"
  UNION ALL SELECT DISTINCT 'L11', a."tenantId", a."id", NULL FROM "AgentAccount" a JOIN "AgentLedgerEntry" e ON e."agentAccountId" = a."id" LEFT JOIN "TripBooking" t ON t."id" = e."bookingId"
   WHERE a."id" = ANY(${ids}::text[]) AND (e."tenantId" <> a."tenantId" OR (e."bookingId" IS NOT NULL
     AND (e."bookingKind" IS DISTINCT FROM 'TRIP' OR t."id" IS NULL OR t."tenantId" <> a."tenantId" OR t."agentAccountId" IS DISTINCT FROM a."id")))
  UNION ALL SELECT 'L4_BOOKING_SUM', a."tenantId", a."id", s."bookingId" FROM "AgentAccount" a
    JOIN (SELECT "agentAccountId", "bookingId", sum("amountSatang")::bigint AS cs, count(*) <> count(DISTINCT "kind") AS dup FROM "AgentLedgerEntry"
           WHERE "agentAccountId" = ANY(${ids}::text[]) AND "kind" = ANY(${CHARGE_SET}::text[]) AND "bookingId" IN
             (SELECT "bookingId" FROM "AgentLedgerEntry" WHERE "agentAccountId" = ANY(${ids}::text[]) AND "bookingId" IS NOT NULL AND "createdAt" >= ${since}::timestamp)
           GROUP BY 1, 2) s ON s."agentAccountId" = a."id"
    JOIN "TripBooking" t ON t."id" = s."bookingId" AND t."tenantId" = a."tenantId"
   WHERE a."id" = ANY(${ids}::text[]) AND (s.cs <> t."netToShopSatang" OR s.dup)`;
export async function runAgentLedgerReconcile(now: Date, opts?: CapacityJobOpts): Promise<AgentLedgerReconcileResult> {
  const out: AgentLedgerReconcileResult = { ok: true, checked: 0, drift: 0, failed: 0, more: false };
  const day = now.toISOString().slice(0, 10);
  const since = new Date(now.getTime() - 2 * 86_400_000).toISOString();
  const drifts: LedgerDrift[] = [];
  const tf = opts?.tenantIds ? Prisma.sql`AND a."tenantId" = ANY(${opts.tenantIds}::text[])` : Prisma.empty;
  const total = (await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM "AgentAccount" a WHERE true ${tf}`)[0]?.n ?? 0;
  const offset = total ? (Math.floor(now.getTime() / 86_400_000) * SWEEP_PAGE_SIZE) % total : 0;
  const startId = (await prisma.$queryRaw<{ id: string }[]>`SELECT a."id" FROM "AgentAccount" a WHERE true ${tf} ORDER BY a."id" OFFSET ${offset} LIMIT 1`)[0]?.id ?? "";
  let cur = "", wrapped = false; // ช่วงแรก id ≥ startId · ช่วงหลัง (วนรอบ) id < startId
  const seg = (w: boolean) => (w ? Prisma.sql`AND a."id" < ${startId}` : Prisma.sql`AND a."id" >= ${startId}`);
  const take = (w: boolean, after: string, n: number) => prisma.$queryRaw<{ id: string }[]>`
    SELECT a."id" FROM "AgentAccount" a WHERE a."id" > ${after} ${seg(w)} ${tf} ORDER BY a."id" LIMIT ${n}`;
  for (;;) {
    if (stopped(opts)) { out.more = true; break; }
    const page = await take(wrapped, cur, SWEEP_PAGE_SIZE);
    if (page.length) cur = page[page.length - 1].id;
    if (page.length < SWEEP_PAGE_SIZE && !wrapped && startId) { // U-2: ชนท้ายช่วง ⇒ วนต่อจากต้นช่วงจนเต็มหน้า
      wrapped = true;
      const more = await take(true, "", SWEEP_PAGE_SIZE - page.length);
      page.push(...more);
      cur = more.length ? more[more.length - 1].id : "";
    }
    if (!page.length) break;
    out.checked += page.length;
    const suspects = await prisma.$queryRaw<LedgerDrift[]>(ledgerDriftSql(page.map((p) => p.id), since));
    for (const acc of [...new Set(suspects.map((s) => s.agentAccountId))]) {
      try { // ตรวจซ้ำใต้ FOR SHARE หัวสมุด (§4.1) — ผู้เขียนที่ค้างอยู่ commit แล้วจึงตัดสิน
        drifts.push(...(await prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SET LOCAL lock_timeout = '2s'`; // U-3: รอล็อกเกิน 2 วิ ⇒ ล้ม ⇒ WARN + ไปบัญชีถัดไป
          await tx.$queryRaw`SELECT 1 AS "x" FROM "AgentBalance" WHERE "agentAccountId" = ${acc} FOR SHARE`;
          return tx.$queryRaw<LedgerDrift[]>(ledgerDriftSql([acc], since));
        })));
      } catch (e) {
        out.failed++;
        await logOps("WARN", "trips.jobs", `agency.ledgerReconcile: ตรวจซ้ำล้ม ${acc}`, { detail: JSON.stringify({ agentAccountId: acc, day, error: e instanceof Error ? e.name : "unknown" }) });
      }
    }
  }
  out.drift = drifts.length;
  if (drifts.length) {
    const seen = await prisma.opsEvent.findMany({ where: { source: "trips.jobs", message: { startsWith: "agency.ledgerReconcile" }, detail: { contains: `@${day}` } }, select: { detail: true } });
    const known = seen.map((x) => x.detail ?? "").join("\n");
    for (const d of drifts) {
      const key = `${d.rule}:${d.agentAccountId}${d.bookingId ? `:${d.bookingId}` : ""}@${day}`;
      if (known.includes(`"${key}"`)) continue;
      await logOps("ERROR", "trips.jobs", `agency.ledgerReconcile: ${d.rule} ${d.agentAccountId}`, { tenantId: d.tenantId, detail: JSON.stringify({ key, ...d }) });
    }
  }
  return out;
}

// TRIPS A1.6a2 ▸ งาน agency.statements รายชั่วโมง (ใบสั่ง A1.6 §3.1 · มติรอบ 5–6 · OB-10): ร่างใบงวดล่าสุดที่ปิดของเอเจนซี่เครดิต (ไม่ออกเอง) + refresh แคชสถานะ
//   ไล่ข้ามร้านก่อนรู้ร้าน (where ผูก tenantId) · ต่อเอเจนซี่หนึ่ง tx (runStatementJobForAgent · lock_timeout 5 วิ) · ล้มหนึ่งราย ⇒ failed + OpsEvent WARN ของร้านนั้น แล้วไปรายถัดไป ◂
export type AgentStatementsJobResult = {
  ok: true; checked: number; generated: number; refreshed: number; failed: number; more: boolean;
  skipped: { notCredit: number; empty: number; prevDraft: number; beforeLast: number; exists: number; notActive: number; notFound: number };
};
export async function runAgentStatements(now: Date, opts?: CapacityJobOpts): Promise<AgentStatementsJobResult> {
  const { runStatementJobForAgent } = await import("./agent-statement");
  const out: AgentStatementsJobResult = { ok: true, checked: 0, generated: 0, refreshed: 0, failed: 0, more: false, skipped: { notCredit: 0, empty: 0, prevDraft: 0, beforeLast: 0, exists: 0, notActive: 0, notFound: 0 } };
  const tf = opts?.tenantIds ? Prisma.sql`AND a."tenantId" = ANY(${opts.tenantIds}::text[])` : Prisma.empty;
  // มติรอบ 7 H1 + ชี้ขาดหลังรอบ 7 (งานรายชั่วโมง): จุดเริ่มหมุนตามชั่วโมง (แบบ runAgentLedgerReconcile U-2) — งานที่ถูกตัดด้วยงบเวลาไม่ทำให้บัญชีท้ายแถวอดตายถาวร
  //   (ไม่มีที่เก็บ cursor ของรอบก่อน ⇒ หมุนตามชั่วโมง · รันซ้ำปลอดภัย: ใบงวดเดิม = exists · refresh เขียนเฉพาะใบที่ค่าเปลี่ยน)
  const total = (await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM "AgentAccount" a WHERE true ${tf}`)[0]?.n ?? 0;
  const offset = total ? (Math.floor(now.getTime() / 3_600_000) * SWEEP_PAGE_SIZE) % total : 0;
  const day = now.toISOString().slice(0, 10);
  const startId = (await prisma.$queryRaw<{ id: string }[]>`SELECT a."id" FROM "AgentAccount" a WHERE true ${tf} ORDER BY a."id" OFFSET ${offset} LIMIT 1`)[0]?.id ?? "";
  let cur = "", wrapped = false;
  const seg = (w: boolean) => (w ? Prisma.sql`AND a."id" < ${startId}` : Prisma.sql`AND a."id" >= ${startId}`);
  // H1: กรองล่วงหน้า "มีงาน" = มีแถวสมุดยังไม่ออกใบก่อนเวลางาน หรือมีใบร่าง/ใบที่แคชยังไม่ PAID (ISSUED/PARTIAL) · แล้วเฉพาะ A11 = CREDIT ที่หน่วยอ้างอิง
  const take = (w: boolean, after: string, n: number) => prisma.$queryRaw<{ id: string; tenantId: string; unitIds: string[] | null; tierId: string | null; work: boolean }[]>`
    SELECT a."id", a."tenantId", a."unitIds", a."tierId",
      (EXISTS (SELECT 1 FROM "AgentLedgerEntry" e WHERE e."agentAccountId" = a."id" AND e."statementId" IS NULL AND e."createdAt" < ${now.toISOString()}::timestamp)
        OR EXISTS (SELECT 1 FROM "AgentStatement" s WHERE s."agentAccountId" = a."id" AND s."tenantId" = a."tenantId" AND s."status" IN ('DRAFT', 'ISSUED', 'PARTIAL'))) AS "work"
    FROM "AgentAccount" a WHERE a."id" > ${after} ${seg(w)} ${tf} ORDER BY a."id" LIMIT ${n}`;
  for (;;) {
    if (stopped(opts)) { out.more = true; break; }
    const page = await take(wrapped, cur, SWEEP_PAGE_SIZE);
    if (page.length) cur = page[page.length - 1].id;
    if (page.length < SWEEP_PAGE_SIZE && !wrapped && startId) { // ชนท้ายช่วง ⇒ วนต่อจากต้นช่วงจนเต็มหน้า
      wrapped = true;
      const more = await take(true, "", SWEEP_PAGE_SIZE - page.length);
      page.push(...more);
      cur = more.length ? more[more.length - 1].id : "";
    }
    if (!page.length) break;
    const work = page.filter((a) => a.work);
    out.checked += page.length - work.length;
    out.skipped.empty += page.length - work.length;
    const unitOf = new Map(work.map((a) => [a.id, [...(a.unitIds ?? [])].sort()[0] ?? null]));
    const withUnit = work.map((a) => ({ a, unit: unitOf.get(a.id) ?? null })).filter((x): x is { a: (typeof work)[number]; unit: string } => x.unit !== null);
    const credit = new Set<string>();
    for (const [tenantId, list] of groupBy(withUnit, (x) => x.a.tenantId)) {
      const r = await resolveSettingsMany({ tenantId }, ["agency.money.paymentMethod"], list.map((x) => ({ unitId: x.unit, agentId: x.a.id, ...(x.a.tierId ? { agentTierId: x.a.tierId } : {}) })), now);
      list.forEach((x, k) => { if (r[k]?.["agency.money.paymentMethod"]?.value === "CREDIT") credit.add(x.a.id); });
    }
    for (const acc of work) {
      if (stopped(opts)) { out.more = true; break; }
      out.checked++;
      // ไม่มี unitIds ⇒ ให้ตัวงานต่อเอเจนซี่ตัดสินเอง (หน่วย TRIPS แรกของร้าน) · มี unitIds แต่ไม่ใช่ CREDIT ⇒ ข้าม
      if ((unitOf.get(acc.id) ?? null) !== null && !credit.has(acc.id)) { out.skipped.notCredit++; continue; }
      try {
        const r = await runStatementJobForAgent(now, acc.tenantId, acc.id);
        out.refreshed += r.refreshed;
        if (r.outcome === "generated") out.generated++;
        else out.skipped[r.outcome]++;
      } catch (e) {
        out.failed++;
        await warnOncePerDay(`agency.statements:fail:${acc.id}@${day}`, `agency.statements: ล้ม ${acc.id}`, acc.tenantId, { agentAccountId: acc.id, day, error: e instanceof CapacityAbort ? `${e.code}:${String(e.details?.reason ?? "")}` : errorCodeOf(e) });
      }
    }
    if (out.more || page.length < SWEEP_PAGE_SIZE) break;
  }
  // H1: ถูกตัดด้วยงบเวลา ⇒ OpsEvent WARN พร้อมจำนวนที่เหลือโดยประมาณ (รอบถัดไปเริ่มที่จุดหมุนใหม่)
  if (out.more) await warnOncePerDay(`agency.statements:cut@${day}`, "agency.statements: ไม่ครบรอบ (งบเวลาหมด)", null, { day, checked: out.checked, total, remainingApprox: Math.max(0, total - out.checked) });
  return out;
}
/** OpsEvent WARN ไม่เกิน 1 ครั้ง/วันต่อคีย์ (คีย์ผูกร้าน/บัญชีและวัน · งานรันทุกชั่วโมง) — แบบ runAgentLedgerReconcile (detail มีคีย์) */
async function warnOncePerDay(key: string, message: string, tenantId: string | null, detail: Record<string, unknown>): Promise<void> {
  try {
    const seen = await prisma.opsEvent.findFirst({ where: { source: "trips.jobs", ...(tenantId ? { tenantId } : {}), message: { startsWith: "agency.statements" }, detail: { contains: `"${key}"` } }, select: { id: true } });
    if (seen) return;
    await logOps("WARN", "trips.jobs", message, { ...(tenantId ? { tenantId } : {}), detail: JSON.stringify({ key, ...detail }) });
  } catch { /* การจดเตือนพลาดไม่ทำให้งานล้ม */ }
}
function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) { const k = key(x); const l = m.get(k); if (l) l.push(x); else m.set(k, [x]); }
  return m;
}
// ◂ TRIPS A1.6a2
// ── W3.2a embed domains ── TRIPS W3.2a ▸ งาน trips.embedDomainVerify (ใบ W3.2 §4 · มติ S2 S3 S4 S7 · OC-4 OC-5 OC-12)
//   หยิบ "ทีละแถว" ≤ 3 แถว/รอบ ด้วย lease (UPDATE เลื่อน nextCheckAt +10 นาที · JOIN ร้าน/หน่วยทัวร์ ACTIVE · SKIP LOCKED)
//   มติรอบ 3 K1: ลำดับ = ร้านที่ไม่มีแถวถูกตรวจใน 5 นาทีล่าสุดก่อน แล้วจึง nextCheckAt ASC (ร้านเดียวยึดหัวคิวไม่ได้) · WARN เมื่อคิวค้าง > 30 นาที (≤ 1/ชม.)
//   → ยิงนอกธุรกรรม (verifyEmbedHost · ไม่ถือล็อก/connection ข้าม I/O) → เขียนผลแบบ CAS บน (id, token, status) ด้วย tenantDb ของร้านนั้น
//   ต้องเหลืองบ ≥ 10 วิก่อนเริ่มแถว · signal/deadline ของงานตัด ⇒ ABORTED (ไม่นับพลาด · เลื่อน +5 นาที) · ความล้มต่อแถว = นับ failed ไม่ throw
//   lease เป็นคำสั่งเขียนข้ามร้านคำสั่งเดียวของไฟล์นี้ (เขียนแค่ nextCheckAt ของแถวที่ถึงกำหนด) — ผลตรวจเขียนผ่าน tenantDb เสมอ ◂
import { verifyEmbedHost, type EmbedVerifyDeps } from "./embed-domains";
import {
  EMBED_FAIR_WINDOW_MS,
  EMBED_JOB_MIN_LEFT_MS,
  EMBED_JOB_ROWS_PER_RUN,
  EMBED_LEASE_MS,
  EMBED_QUEUE_LAG_WARN_EVERY_MS,
  EMBED_QUEUE_LAG_WARN_MS,
  embedNextStateOf,
  type EmbedCheckRow,
} from "./embed-domains-core";
import { tenantDb } from "@/lib/core/db";

export type EmbedDomainJobOpts = { signal?: AbortSignal; deadline?: number; deps?: EmbedVerifyDeps };
export type EmbedDomainJobResult = { checked: number; verified: number; failed: number; deferred: number; errors: number };
type LeasedEmbedRow = EmbedCheckRow & { id: string; tenantId: string; unitId: string; host: string; token: string };

const pgTs = (d: Date) => d.toISOString();
async function leaseEmbedRow(now: Date): Promise<LeasedEmbedRow | null> {
  const until = new Date(now.getTime() + EMBED_LEASE_MS);
  const rows = await prisma.$queryRaw<LeasedEmbedRow[]>`
    UPDATE "TripEmbedDomain" d SET "nextCheckAt" = (${pgTs(until)}::timestamptz AT TIME ZONE 'UTC'), "updatedAt" = (${pgTs(new Date())}::timestamptz AT TIME ZONE 'UTC')
    WHERE d."id" = (
      SELECT e."id" FROM "TripEmbedDomain" e
      JOIN "BusinessUnit" u ON u."id" = e."unitId" AND u."tenantId" = e."tenantId" AND u."status" = 'ACTIVE' AND u."type" = 'TRIPS'
      JOIN "Tenant" t ON t."id" = e."tenantId" AND t."status" = 'ACTIVE'
      WHERE e."status" IN ('PENDING', 'VERIFIED') AND e."nextCheckAt" <= (${pgTs(now)}::timestamptz AT TIME ZONE 'UTC')
      ORDER BY EXISTS (
          SELECT 1 FROM "TripEmbedDomain" y
          WHERE y."tenantId" = e."tenantId"
            AND y."lastCheckedAt" > (${pgTs(new Date(now.getTime() - EMBED_FAIR_WINDOW_MS))}::timestamptz AT TIME ZONE 'UTC')
            AND y."lastCheckedAt" <= (${pgTs(now)}::timestamptz AT TIME ZONE 'UTC')
        ) ASC, e."nextCheckAt" ASC, e."id" ASC
      LIMIT 1
      FOR UPDATE OF e SKIP LOCKED
    )
    AND d."status" IN ('PENDING', 'VERIFIED') AND d."nextCheckAt" <= (${pgTs(now)}::timestamptz AT TIME ZONE 'UTC')
    RETURNING d."id", d."tenantId", d."unitId", d."host", d."token", d."status", d."method", d."failStreak", d."softFails", d."pendingSince", d."verifiedAt", d."createdAt", d."lastError"`;
  return rows[0] ?? null;
}

/** ตรวจโดเมนฝังที่ถึงกำหนด (ข้ามร้าน) — คืน {checked, verified, failed, deferred, errors} · ไม่ throw ต่อแถว */
export async function runEmbedDomainChecks(now: Date, opts?: EmbedDomainJobOpts): Promise<EmbedDomainJobResult> {
  const out: EmbedDomainJobResult = { checked: 0, verified: 0, failed: 0, deferred: 0, errors: 0 };
  const deadline = typeof opts?.deadline === "number" && Number.isFinite(opts.deadline) ? opts.deadline : Date.now() + 12_000;
  await warnEmbedQueueLag(now).catch(() => undefined); // K1(4): วัดคิวก่อนหยิบ (หลังหยิบแถวค้างหายไปแล้ว)
  for (let n = 0; n < EMBED_JOB_ROWS_PER_RUN; n++) {
    if (opts?.signal?.aborted || deadline - Date.now() < EMBED_JOB_MIN_LEFT_MS) break;
    const row = await leaseEmbedRow(now);
    if (!row) break;
    try {
      const cut = [AbortSignal.timeout(Math.max(1, deadline - Date.now())), ...(opts?.signal ? [opts.signal] : [])];
      const result = await verifyEmbedHost(row.host, row.token, { ...(opts?.deps ?? {}), signal: AbortSignal.any(cut) });
      const next = embedNextStateOf(row, result, now);
      const db = tenantDb({ tenantId: row.tenantId, unitId: row.unitId });
      const cas = { id: row.id, tenantId: row.tenantId, unitId: row.unitId, token: row.token, status: row.status };
      if (next.kind === "defer") {
        await db.tripEmbedDomain.updateMany({ where: cas, data: { nextCheckAt: next.nextCheckAt, lastError: next.lastError } });
        out.deferred++;
        continue;
      }
      out.checked++;
      const p = next.patch;
      await db.$transaction(async (tx) => {
        const u = await tx.tripEmbedDomain.updateMany({ where: cas, data: p });
        if (u.count !== 1 || (next.event !== "verified" && next.event !== "expired")) return;
        await tx.auditLog.create({
          data: {
            tenantId: row.tenantId, unitId: row.unitId, actorType: "SYSTEM", actorId: null, action: `trips.embed_domain.${next.event}`, targetType: "TripEmbedDomain", targetId: row.id,
            after: { host: row.host, method: p.method, code: p.lastError, failStreak: p.failStreak },
          },
        });
      });
      if (p.status === "VERIFIED" && result.ok) out.verified++;
      else out.failed++;
    } catch (e) {
      out.errors++;
      await logOps("WARN", "trips.jobs", "trips.embedDomainVerify: ตรวจแถวล้ม", { tenantId: row.tenantId, detail: JSON.stringify({ id: row.id, error: e instanceof Error ? e.name : "unknown" }) }).catch(() => undefined);
    }
  }
  return out;
}
const EMBED_LAG_MSG = "trips.embedDomainVerify: คิวตรวจโดเมนค้าง";
/** K1(4): แถวที่ถึงกำหนดค้างนานสุดเลย 30 นาที ⇒ OpsEvent WARN (dedupe ≤ 1 ครั้ง/ชม. ตามเวลาจริง) — อ่านอย่างเดียว */
async function warnEmbedQueueLag(now: Date): Promise<void> {
  const rows = await prisma.$queryRaw<{ oldest: Date | null; n: number }[]>`
    SELECT min(e."nextCheckAt") AS "oldest", count(*)::int AS "n" FROM "TripEmbedDomain" e
    JOIN "BusinessUnit" u ON u."id" = e."unitId" AND u."tenantId" = e."tenantId" AND u."status" = 'ACTIVE' AND u."type" = 'TRIPS'
    JOIN "Tenant" t ON t."id" = e."tenantId" AND t."status" = 'ACTIVE'
    WHERE e."status" IN ('PENDING', 'VERIFIED') AND e."nextCheckAt" <= (${pgTs(new Date(now.getTime() - EMBED_QUEUE_LAG_WARN_MS))}::timestamptz AT TIME ZONE 'UTC')`;
  const oldest = rows[0]?.oldest;
  if (!oldest) return;
  const seen = await prisma.opsEvent.findFirst({ where: { source: "trips.jobs", message: EMBED_LAG_MSG, createdAt: { gt: new Date(Date.now() - EMBED_QUEUE_LAG_WARN_EVERY_MS) } }, select: { id: true } });
  if (seen) return;
  await logOps("WARN", "trips.jobs", EMBED_LAG_MSG, { detail: JSON.stringify({ lagMin: Math.round((now.getTime() - oldest.getTime()) / 60_000), overdueRows: rows[0]?.n ?? 0 }) });
}
// ── /W3.2a embed domains ──
// ── T1.10d import purge ──
// TRIPS T1.10d ▸ งานลบตามกำหนดของการนำเข้าจากไฟล์ (เงื่อนไขรับรอบ d · มติรอบ 3/7) — รายชั่วโมงผ่าน /api/cron/hourly (ไม่อยู่ในตัวจัดคิวรายนาที · CR-5 ของ t1.10a)
//   หน่วยที่มีงาน = ร่างค้างเกิน 7 วัน หรือการนำเข้าที่ปิดแล้ว (APPLIED/UNDONE) ที่ยังไม่ล้างข้อมูลจากไฟล์
//   + (r2 มติรอบ 8 ข้อ 3) การนำเข้าค้าง APPLYING/UNDOING ที่ claim หมดอายุ (บริการตัดสินอายุเอง) · prisma ดิบอ่านหน่วยข้ามร้านอย่างเดียว
//   ต่อหน่วยเรียก purgeTripImports (บริการเดิมของรอบ a · ตัดสินกำหนดต่อการนำเข้าเอง: max(undoDays, keepFileDays) หลังปิด · ร่าง > 7 วัน) — ของที่ยังไม่ถึงกำหนดไม่ถูกแตะ
//   หมุนลำดับหน่วยรายชั่วโมง · เคารพ signal/deadline · ล้มรายหน่วย ⇒ failed (รหัสสั้น) แล้วไปต่อ ◂
export type TripImportPurgeJobResult = { units: number; draftsDeleted: number; purged: number; filesDeleted: number; more: boolean; failed: TripJobFailure[] };
export async function runTripImportPurge(
  now: Date,
  opts?: TripJobOpts & { deadline?: number; storage?: { del?: (path: string) => Promise<number> } },
): Promise<TripImportPurgeJobResult> {
  const out: TripImportPurgeJobResult = { units: 0, draftsDeleted: 0, purged: 0, filesDeleted: 0, more: false, failed: [] };
  const draftBefore = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const tf = opts?.tenantIds ? Prisma.sql`AND "tenantId" = ANY(${opts.tenantIds}::text[])` : Prisma.empty;
  const bucket = String(Math.floor(now.getTime() / 3_600_000));
  const units = await prisma.$queryRaw<{ tenantId: string; unitId: string }[]>`
    SELECT DISTINCT "tenantId", "unitId", md5("unitId" || ${bucket}) AS o FROM "TripImportBatch"
    WHERE ((status = 'DRAFT' AND "createdAt" < ${draftBefore}::timestamp) OR (status IN ('APPLIED', 'UNDONE') AND "parsedPurgedAt" IS NULL)
      OR (status IN ('APPLYING', 'UNDOING') AND "parsedPurgedAt" IS NULL AND ("claimUntil" IS NULL OR "claimUntil" < ${now.toISOString()}::timestamp))) ${tf}
    ORDER BY o`;
  const { purgeTripImports } = await import("./import");
  for (const u of units) {
    if (opts?.signal?.aborted || (typeof opts?.deadline === "number" && Date.now() >= opts.deadline)) {
      out.more = true;
      break;
    }
    try {
      const r = await purgeTripImports({ tenantId: u.tenantId }, { unitId: u.unitId }, { now, ...(opts?.storage?.del ? { del: opts.storage.del } : {}) });
      if (r.ok !== true) {
        out.failed.push({ tenantId: u.tenantId, unitId: u.unitId, code: r.code });
        continue;
      }
      out.units++;
      out.draftsDeleted += r.draftsDeleted;
      out.purged += r.purged;
      out.filesDeleted += r.filesDeleted;
    } catch (e) {
      out.failed.push({ tenantId: u.tenantId, unitId: u.unitId, code: errorCodeOf(e) });
    }
  }
  await reportFailures("trips.importPurge", out.failed);
  return out;
}
// ── /T1.10d import purge ──
// ── T1.5a2 close ── TRIPS T1.5a2 ▸ งาน trips.autoClose (ใบ T1.5 §3 · มติ M2 M4 M8 · OQ177 · มติรอบ 6): ทุก 60 นาที · ข้ามร้าน (อ่านไม่ล็อกที่นี่ · เขียนต่อร้านใน trips/close.ts ด้วย tenantDb)
//   ก. ปิดเอง (X17 ของหน่วย/สินค้า · null = ไม่ปิด · หน่วย ACTIVE เท่านั้น MN-7) เฉพาะรอบที่ไม่มีเช็กอินที่มีผล หรือทุกการจองมีคนมา — สแกนบางส่วน ⇒ ไม่ปิด + WARN วันละครั้ง
//   ข. สรุปไม่มา (ทุกร้าน ไม่ขึ้นกับ X17 · M8(1)) — พ้นช่วงแก้ที่ตรึงในแถวปิด ⇒ RETAINED/ยกเลิกงวดค้าง/คอมฯ · รันซ้ำจบ (accountingState) · ถูกข้าม ⇒ ไม่หยิบซ้ำ (MN-2)
//   ค. คอมฯ ของการจองที่ยกเลิกบนรอบใดก็ได้ที่พ้น startsAt (MJ-1) · ง. WARN วันละครั้ง: รอบจบ > 72 ชม. ยังไม่ปิด (M8(2)) · ขายหลังปิด (M4(2))
//   มติรอบ 6 MN-3/MN-5: ไม่มีขอบล่างของเวลา · ไล่ด้วย cursor เรียงใหม่ → เก่า (รอบใหม่ไม่ถูกรอบเก่าที่ค้างบัง) · เพดานแถวต่อขั้นต่อรอบงาน AUTO_CLOSE_MAX_ROWS ⇒ more
//   ทีละรอบ/การจอง ธุรกรรมละหนึ่ง · เคารพ signal/deadline · ความล้มต่อแถว = นับ failed ไม่ throw ◂
import { AUTO_CLOSE_JOB, CLOSE_OVERDUE_HOURS } from "./close-core";
import { SETTLE_BLOCKED_ACTION, autoCloseDepartureForJob, settleCancelledDepartureForJob, settleNoShowForJob } from "./close";
export type TripAutoCloseResult = { closed: number; partial: number; raced: number; settled: number; commissionsEarned: number; commissionsVoided: number; failed: CapacityJobFailure[]; more: boolean };
const AUTO_CLOSE_KEY = "trips.ops.autoCloseHoursAfterEnd";
const AUTO_CLOSE_PAGE = 200;
/** เพดานแถวที่อ่านต่อขั้นต่อรอบงาน (ก ข ค) — เกิน ⇒ more = true · รอบงานถัดไปเริ่มจากรายการใหม่สุดอีกครั้ง */
export const AUTO_CLOSE_MAX_ROWS = 2000;
/** MN-9: คีย์เตือนทุกตัวมีวันอยู่แล้ว (`…@YYYY-MM-DD`) ⇒ ค้น OpsEvent เฉพาะ 26 ชม. ล่าสุดตามนาฬิกาจริง (ดัชนี source + createdAt) ไม่สแกนทั้งประวัติ */
const WARN_ONCE_LOOKBACK_MS = 26 * 3_600_000;
async function warnAutoCloseOnce(key: string, message: string, tenantId: string, detail: Record<string, unknown>): Promise<void> {
  try {
    const seen = await prisma.opsEvent.findFirst({
      where: { source: "trips.jobs", createdAt: { gte: new Date(Date.now() - WARN_ONCE_LOOKBACK_MS) }, tenantId, message: { startsWith: AUTO_CLOSE_JOB }, detail: { contains: `"${key}"` } },
      select: { id: true },
    });
    if (seen) return;
    await logOps("WARN", "trips.jobs", message, { tenantId, detail: JSON.stringify({ key, ...detail }) });
  } catch { /* การจดเตือนพลาดไม่ทำให้งานล้ม */ }
}
export async function runTripAutoClose(now: Date, opts?: CapacityJobOpts): Promise<TripAutoCloseResult> {
  const out: TripAutoCloseResult = { closed: 0, partial: 0, raced: 0, settled: 0, commissionsEarned: 0, commissionsVoided: 0, failed: [], more: false };
  const tally = new FailureTally();
  const iso = now.toISOString();
  const day = iso.slice(0, 10);
  const ids = opts?.tenantIds;
  const tf = (alias: string) => (Array.isArray(ids) ? Prisma.sql`AND ${Prisma.raw(`${alias}."tenantId"`)} = ANY(${ids}::text[])` : Prisma.empty);
  try {
    // ก. ปิดเอง (หน่วย ACTIVE · ไม่มีขอบล่าง · ใหม่ → เก่า)
    const x17 = new Map<string, number | null>();
    let cursor: { at: string; id: string } | null = null;
    let seenA = 0;
    for (let walking = true; walking && !stopped(opts); ) {
      const after: Prisma.Sql = cursor ? Prisma.sql`AND (d."endsAt", d."id") < (${cursor.at}::timestamp, ${cursor.id})` : Prisma.empty;
      const rows: { id: string; tenantId: string; unitId: string; productId: string; endsAt: Date }[] = await prisma.$queryRaw`
        SELECT d."id", d."tenantId", d."unitId", d."productId", d."endsAt" FROM "TripDeparture" d
          JOIN "BusinessUnit" u ON u."id" = d."unitId" AND u."tenantId" = d."tenantId" AND u."status" = 'ACTIVE'
        WHERE d."status" <> 'CANCELLED' AND d."cancelKind" IS NULL AND d."endsAt" <= ${iso}::timestamp ${tf("d")} ${after}
          AND NOT EXISTS (SELECT 1 FROM "TripDepartureClose" c WHERE c."departureId" = d."id" AND c."tenantId" = d."tenantId")
          AND EXISTS (SELECT 1 FROM "TripBooking" b WHERE b."departureId" = d."id" AND b."tenantId" = d."tenantId" AND b."status" IN ('CONFIRMED', 'PART_PAID', 'PAID'))
        ORDER BY d."endsAt" DESC, d."id" DESC LIMIT ${AUTO_CLOSE_PAGE}`;
      walking = rows.length === AUTO_CLOSE_PAGE;
      for (const d of rows) {
        if (stopped(opts) || seenA >= AUTO_CLOSE_MAX_ROWS) { out.more = true; walking = false; break; }
        seenA++;
        cursor = { at: new Date(d.endsAt).toISOString(), id: d.id };
        try {
          const ck = `${d.tenantId}|${d.unitId}|${d.productId}`;
          if (!x17.has(ck)) {
            const v = (await resolveSettings({ tenantId: d.tenantId }, [AUTO_CLOSE_KEY], { unitId: d.unitId, productId: d.productId }, now))[AUTO_CLOSE_KEY]?.value;
            x17.set(ck, typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null);
          }
          const h = x17.get(ck) ?? null;
          if (h === null || new Date(d.endsAt).getTime() + h * 3_600_000 > now.getTime()) continue;
          const r = await autoCloseDepartureForJob(d.tenantId, d.unitId, d.id, now);
          if (r === "CLOSED") out.closed++;
          else if (r === "RACED") out.raced++;
          else if (r === "PARTIAL_SCAN" || r === "OPEN_REFUND" || r === "NEEDS_REVIEW") {
            out.partial++;
            await warnAutoCloseOnce(`autoClose:${r}:${d.id}@${day}`, `${AUTO_CLOSE_JOB}: ไม่ปิดเอง (${r}) — รอร้านปิดทริป`, d.tenantId, { unitId: d.unitId, departureId: d.id, reason: r });
          }
        } catch (e) {
          tally.add(d.tenantId, d.unitId, capCodeOf(e));
        }
      }
    }
    // ข. สรุปไม่มา (ทุกร้าน) · MN-2: การจองที่ถูกข้ามแล้ว (audit ตราตรงกับแถวปัจจุบัน) ไม่หยิบซ้ำ
    let lastId = "";
    let seenB = 0;
    for (let walking = true; walking && !stopped(opts); ) {
      const rows: { id: string; tenantId: string; unitId: string }[] = await prisma.$queryRaw`
        SELECT b."id", b."tenantId", b."unitId" FROM "TripBooking" b JOIN "TripDepartureClose" c ON c."departureId" = b."departureId" AND c."tenantId" = b."tenantId"
        WHERE b."status" = 'NO_SHOW' AND b."accountingState" <> 'RECOGNISED' ${tf("b")} AND b."id" > ${lastId}
          AND (CASE WHEN b."closedOutAt" IS NULL THEN c."noShowFixUntil" ELSE b."closedOutAt" + (c."noShowFixUntil" - c."closedAt") END) <= ${iso}::timestamp
          AND NOT EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."action" = ${SETTLE_BLOCKED_ACTION} AND a."tenantId" = b."tenantId" AND a."targetId" = b."id"
            AND a."after"->>'version' = b."version"::text AND a."after"->>'updatedAtMs' = (round(extract(epoch FROM b."updatedAt") * 1000))::bigint::text)
        ORDER BY b."id" LIMIT ${AUTO_CLOSE_PAGE}`;
      walking = rows.length === AUTO_CLOSE_PAGE;
      for (const b of rows) {
        if (stopped(opts) || seenB >= AUTO_CLOSE_MAX_ROWS) { out.more = true; walking = false; break; }
        seenB++;
        lastId = b.id;
        try {
          if ((await settleNoShowForJob(b.tenantId, b.unitId, b.id, now)) === "SETTLED") out.settled++;
        } catch (e) {
          tally.add(b.tenantId, b.unitId, capCodeOf(e));
        }
      }
    }
    // ค. คอมฯ ของการจองที่ยกเลิก — รอบใดก็ได้ที่พ้น startsAt (MJ-1) · cursor (startsAt, id) ใหม่ → เก่า · ตัดรอบที่ทุกการจองยังมีคำขอคืนเปิด
    let cur: { at: string; id: string } | null = null;
    let seenC = 0;
    for (let walking = true; walking && !stopped(opts); ) {
      const after: Prisma.Sql = cur ? Prisma.sql`AND (d."startsAt", d."id") < (${cur.at}::timestamp, ${cur.id})` : Prisma.empty;
      const deps: { id: string; tenantId: string; unitId: string; startsAt: Date }[] = await prisma.$queryRaw`
        SELECT d."id", d."tenantId", d."unitId", d."startsAt" FROM "TripDeparture" d
        WHERE d."startsAt" <= ${iso}::timestamp ${tf("d")} ${after}
          AND EXISTS (SELECT 1 FROM "TripBooking" b JOIN "AgentCommission" c ON c."tenantId" = b."tenantId" AND c."bookingKind" = 'TRIP' AND c."bookingId" = b."id" AND c."status" = 'PENDING'
            WHERE b."departureId" = d."id" AND b."tenantId" = d."tenantId" AND b."status" = 'CANCELLED'
              AND NOT EXISTS (SELECT 1 FROM "TripRefundRequest" r WHERE r."bookingId" = b."id" AND r."tenantId" = b."tenantId" AND r."status" IN ('REQUESTED', 'QUOTED', 'APPROVED', 'EXECUTING', 'FAILED')))
        ORDER BY d."startsAt" DESC, d."id" DESC LIMIT ${AUTO_CLOSE_PAGE}`;
      walking = deps.length === AUTO_CLOSE_PAGE;
      for (const d of deps) {
        if (stopped(opts) || seenC >= AUTO_CLOSE_MAX_ROWS) { out.more = true; walking = false; break; }
        seenC++;
        cur = { at: new Date(d.startsAt).toISOString(), id: d.id };
        try {
          const r = await settleCancelledDepartureForJob(d.tenantId, d.unitId, d.id, now);
          out.commissionsEarned += r.earned;
          out.commissionsVoided += r.voided;
          if (r.skipped.length) {
            await warnAutoCloseOnce(`autoClose:CANCELLED_COMMISSION:${d.id}@${day}`, `${AUTO_CLOSE_JOB}: ข้ามค่าคอมฯ ของการจองที่ยกเลิก ${r.skipped.length} รายการ (คง PENDING · ต้องตรวจ)`, d.tenantId, { unitId: d.unitId, departureId: d.id, skipped: r.skipped.slice(0, 50) });
          }
        } catch (e) {
          tally.add(d.tenantId, d.unitId, capCodeOf(e));
        }
      }
    }
    // ง. เตือน: จบเกิน 72 ชม. ยังไม่ปิด · ขายหลังปิด (วันละครั้งต่อรอบ · ไม่มีขอบล่าง MN-3 · ใหม่ → เก่า 200 ต่อชนิด)
    if (!stopped(opts)) {
      const overdue = new Date(now.getTime() - CLOSE_OVERDUE_HOURS * 3_600_000).toISOString();
      const warnRows: { id: string; tenantId: string; unitId: string; k: string }[] = await prisma.$queryRaw`
        (SELECT d."id", d."tenantId", d."unitId", 'OVERDUE' AS "k" FROM "TripDeparture" d
          WHERE d."status" <> 'CANCELLED' AND d."cancelKind" IS NULL AND d."endsAt" <= ${overdue}::timestamp ${tf("d")}
            AND NOT EXISTS (SELECT 1 FROM "TripDepartureClose" c WHERE c."departureId" = d."id" AND c."tenantId" = d."tenantId")
            AND EXISTS (SELECT 1 FROM "TripBooking" b WHERE b."departureId" = d."id" AND b."tenantId" = d."tenantId" AND b."status" IN ('CONFIRMED', 'PART_PAID', 'PAID'))
          ORDER BY d."endsAt" DESC, d."id" LIMIT ${AUTO_CLOSE_PAGE})
        UNION ALL
        (SELECT c."departureId" AS "id", c."tenantId", c."unitId", 'LATE_SALE' AS "k" FROM "TripDepartureClose" c
          WHERE EXISTS (SELECT 1 FROM "TripBooking" b WHERE b."departureId" = c."departureId" AND b."tenantId" = c."tenantId" AND b."status" IN ('CONFIRMED', 'PART_PAID', 'PAID')) ${tf("c")}
          ORDER BY c."closedAt" DESC, c."departureId" LIMIT ${AUTO_CLOSE_PAGE})`;
      for (const w of warnRows) {
        if (stopped(opts)) { out.more = true; break; }
        await warnAutoCloseOnce(`autoClose:${w.k}:${w.id}@${day}`, `${AUTO_CLOSE_JOB}: ${w.k === "OVERDUE" ? "รอบจบเกิน 72 ชม. ยังไม่ปิดทริป" : "มีการจองที่ขายหลังปิดทริป"}`, w.tenantId, { unitId: w.unitId, departureId: w.id, reason: w.k });
      }
    }
  } catch (e) {
    tally.add("", "", capCodeOf(e));
  }
  if (stopped(opts)) out.more = true;
  out.failed = tally.list();
  if (out.failed.length) await logOps("WARN", "trips.jobs", `${AUTO_CLOSE_JOB}: ล้ม ${out.failed.length} รายการ`, { detail: JSON.stringify(out.failed.slice(0, 50)) }).catch(() => undefined);
  return out;
}
// ── /T1.5a2 close ──
