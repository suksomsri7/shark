// ─────────────────────────────────────────────────────────────
// trips/vehicle-plan-core.ts — ตัวช่วยบริสุทธิ์ของแผนรถของรอบ (RUN TRIPS T1.4b §2 §2.1 + มติผู้คุมรอบ 1–3)
//   ชนิด/ค่าคงที่ · zod ของอินพุตบันทึก (ตัวเขียนเข้ม · ตัวอ่าน parseRunStops ผ่อน) · ค่าเสนอเวลา/จุดรับ (proposeStops) · เวลา/จุดที่ลูกค้าได้รับแจ้ง (factsOfRuns)
// 🔴 ไม่มี I/O · ไม่อ่านนาฬิกา · import ได้เฉพาะไฟล์บริสุทธิ์ของโมดูลนี้ — คอมโพเนนต์ 'use client' import ไฟล์นี้ได้
// 🔴 รูป stop ที่เขียน = รูปที่ parseRunStops คืน (bookingId · place ตัดช่องว่าง · note ตัดช่องว่าง/ว่าง ⇒ null · time) — อ่านกลับแล้วเท่ากันทุกตัว
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { RUN_STOPS_MAX, type RunStop } from "./manifest-core";
import { pickupWindowFor, type PickupZoneDTO } from "./pickup-core";

export const VEHICLE_PLAN_ERRORS = ["INVALID_INPUT", "STALE", "BAD_STATE", "RESOURCE_KIND", "RESOURCE_INACTIVE", "DUPLICATE_RUN", "RESOURCE_CLASH", "FORBIDDEN", "NOT_FOUND", "UNIT_NOT_TRIPS", "BUSY"] as const;
export type VehiclePlanErrorCode = (typeof VEHICLE_PLAN_ERRORS)[number];
/** reason ของ INVALID_INPUT ที่จอต้องแยกข้อความ */
export const VEHICLE_PLAN_REASONS = ["UNKNOWN_RUN", "RUN_RESOURCE_CHANGED", "UNKNOWN_BOOKING", "DUPLICATE_STOP", "PICKUP_AFTER_DEPART", "IDEMPOTENCY_MISMATCH"] as const;
export type VehiclePlanReason = (typeof VEHICLE_PLAN_REASONS)[number];
/** คำเตือนของการบันทึก (ไม่กัก) */
export const VEHICLE_PLAN_WARNINGS = ["SEAT_OVER", "DROPPED_STALE", "AFTER_REMINDER", "RUN_VEHICLE_UNASSIGNED"] as const;
export const DRIVER_NAME_MAX = 60;
export const END_PLACE_MAX = 120;
export const STOP_TEXT_MAX = 120;
/** รถต่อรอบสูงสุด (= เพดานตัวอ่านใบรายชื่อ RUN_CAP) */
export const VEHICLE_RUNS_MAX = 50;
/** ผู้มาเองต่อรอบสูงสุด (= เพดานการจองของใบรายชื่อ) */
export const SELF_STOPS_MAX = 200;
/** ชนิดทรัพยากรที่เป็นรถรับส่งได้ */
export const VEHICLE_KINDS = ["VAN", "OTHER"] as const;

/**
 * อักขระควบคุมที่ไม่รับ = ชุดเดียวกับ CHECK `!~ '[[:cntrl:]]'` ของฐาน (glibc UTF-8): C0 · DEL · C1 · U+2028/U+2029 (รอบแก้ m3)
 * — ผ่าน zod แล้วต้องไม่ชน CHECK (ไม่ throw 23514)
 */
export const CTL_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const CTL_ALL_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
/**
 * ข้อความเสนอ (ชื่อโรงแรม/จุดนัด/ชื่อโซน) → ค่าที่ตัวเขียนรับแน่นอน (รอบแก้ m4): อักขระควบคุม/ขึ้นบรรทัด → ช่องว่าง · ช่องว่างซ้ำ → ตัวเดียว · ตัดหัวท้าย ·
 * ตัดที่ max หน่วย UTF-16 (ไม่ทิ้ง surrogate ครึ่งตัวไว้ท้าย) · ว่าง ⇒ ""
 */
export function oneLine(s: string | null | undefined, max: number = STOP_TEXT_MAX): string {
  if (typeof s !== "string") return "";
  let t = s.replace(CTL_ALL_RE, " ").replace(/\s+/g, " ").trim();
  if (t.length > max) {
    t = t.slice(0, max);
    const last = t.charCodeAt(t.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) t = t.slice(0, -1);
    t = t.trimEnd();
  }
  return t;
}
export const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID = z.string().min(1).max(128).refine((s) => !CTL_RE.test(s) && s.trim() === s, { message: "รหัสไม่ถูกต้อง" });
/** ข้อความ 1..max ตัวหลังตัดช่องว่าง · มีอักขระควบคุม (รวมขึ้นบรรทัด) ⇒ ไม่รับ · ผล = ค่าที่ตัดช่องว่างแล้ว */
const text = (max: number) =>
  z
    .string()
    .max(max + 64)
    .refine((s) => !CTL_RE.test(s), { message: "มีอักขระควบคุม" })
    .transform((s) => s.trim())
    .pipe(z.string().min(1).max(max));
const HM = z.string().regex(HM_RE, { message: "เวลาต้องเป็น HH:MM" });

export const runStopInSchema = z.strictObject({
  bookingId: ID,
  place: text(STOP_TEXT_MAX),
  note: z
    .string()
    .max(STOP_TEXT_MAX + 64)
    .refine((s) => !CTL_RE.test(s), { message: "มีอักขระควบคุม" })
    .transform((s) => s.trim())
    .pipe(z.string().max(STOP_TEXT_MAX))
    .nullable()
    .optional(),
  time: HM,
});
export const vehicleRunInSchema = z.strictObject({
  id: ID.optional(),
  resourceId: ID,
  driverName: text(DRIVER_NAME_MAX).nullable().optional(),
  endPlace: text(END_PLACE_MAX).nullable().optional(),
  endTime: HM.nullable().optional(),
  stops: z.array(runStopInSchema).max(RUN_STOPS_MAX),
});
export const saveVehiclePlanSchema = z.strictObject({
  unitId: ID,
  departureId: ID,
  expectedVersion: z.number().int().min(0).max(2_147_483_647),
  idempotencyKey: ID,
  runs: z.array(vehicleRunInSchema).max(VEHICLE_RUNS_MAX),
  self: z.array(runStopInSchema).max(SELF_STOPS_MAX),
});
export type VehiclePlanInput = z.input<typeof saveVehiclePlanSchema>;
export type VehiclePlanParsed = z.output<typeof saveVehiclePlanSchema>;
export type RunInParsed = z.output<typeof vehicleRunInSchema>;

/** path ของ zod → "runs[0].stops[1].time" */
export function pathText(path: readonly PropertyKey[]): string {
  let out = "";
  for (const p of path) out += typeof p === "number" ? `[${p}]` : `${out ? "." : ""}${String(p)}`;
  return out;
}
/** stop ที่ผ่าน zod → รูปที่เขียน (= รูปของ parseRunStops) */
export function stopOut(s: z.output<typeof runStopInSchema>): RunStop {
  const note = typeof s.note === "string" && s.note.length > 0 ? s.note : null;
  return { bookingId: s.bookingId, place: s.place, note, time: s.time };
}

/** แฮชของคำขอ (คีย์กันซ้ำ): เนื้อแผนหลัง normalize + expectedVersion — ข้อความคงที่ไม่ขึ้นกับลำดับคีย์ของผู้เรียก */
export function planRequestCanon(v: VehiclePlanParsed): string {
  return JSON.stringify({
    d: v.departureId,
    e: v.expectedVersion,
    r: v.runs.map((r) => [r.id ?? null, r.resourceId, r.driverName ?? null, r.endPlace ?? null, r.endTime ?? null, r.stops.map((s) => { const o = stopOut(s); return [o.bookingId, o.place, o.note, o.time]; })]),
    s: v.self.map((s) => { const o = stopOut(s); return [o.bookingId, o.place, o.note, o.time]; }),
  });
}

// ═══════════════ ค่าเสนอ (ใบ §2.1 proposeStops + B-m7 B-m8 + มติรอบ 3 ข้อ 1 · MJ-6) ═══════════════
export type ProposalSource = "ZONE" | "FIRST_ZONE" | "SELF" | "NONE";
export type Proposal = { bookingId: string; time: string | null; place: string; source: ProposalSource };
export type ProposeInput = {
  /** เวลาออกของรอบตามเวลาหน่วย "HH:MM" */
  departTime: string;
  /** จุดนัดของสินค้า (ข้อความตามภาษา) */
  meetingPoint: string | null;
  zones: readonly PickupZoneDTO[];
  bookings: readonly { bookingId: string; code: string; zoneId: string | null; hint: string | null }[];
};
const minOf = (hm: string): number | null => (HM_RE.test(hm) ? Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) : null);
const usable = (z1: PickupZoneDTO | undefined): z1 is PickupZoneDTO => !!z1 && z1.active && !z1.corrupt;
/** ข้อความเสนอที่ไม่ว่างหลังทำเป็นบรรทัดเดียว ≤ 120 (m4) ⇒ ค่าเสนอทุกตัวผ่าน runStopInSchema.shape.place */
const nonEmpty = (s: string | null | undefined): string | null => oneLine(s) || null;
/**
 * ค่าเริ่มของเวลา/จุดรับต่อการจอง (อ่านอย่างเดียว · ไม่เลือกคันให้)
 * โซน ZONE ⇒ เวลาเริ่มของช่วงรับ (รับวันก่อน ⇒ time null) · จุด = hint ?? ชื่อโซน · โซน SELF ⇒ เวลา MEET · จุด = จุดนัดสินค้า ?? ชื่อโซน
 * ไม่มีโซน / โซนไม่รู้จัก / ปิด ⇒ time null · source NONE · จุด = hint ?? "" (ไม่เดาโซนแรก — มติรอบ 3 ข้อ 1)
 * เรียง เวลา (null ท้าย) → code → bookingId · ไม่แก้อินพุต
 */
export function proposeStops(input: ProposeInput): Proposal[] {
  const dep = minOf(input.departTime);
  const zoneOf = new Map(input.zones.map((z1) => [z1.id, z1]));
  const out = input.bookings.map((b): Proposal & { code: string } => {
    const hint = nonEmpty(b.hint);
    const z1 = b.zoneId ? zoneOf.get(b.zoneId) : undefined;
    if (!usable(z1) || dep === null) return { bookingId: b.bookingId, code: b.code, time: null, place: hint ?? "", source: "NONE" };
    const w = pickupWindowFor(z1, dep);
    if (w.kind === "MEET") return { bookingId: b.bookingId, code: b.code, time: w.atMin >= 0 ? w.atHm : null, place: nonEmpty(input.meetingPoint) ?? oneLine(z1.name.th), source: "SELF" };
    return { bookingId: b.bookingId, code: b.code, time: w.dayBefore ? null : w.fromHm, place: hint ?? oneLine(z1.name.th), source: "ZONE" };
  });
  out.sort((x, y) => (x.time === null ? 1 : 0) - (y.time === null ? 1 : 0) || (x.time ?? "").localeCompare(y.time ?? "") || x.code.localeCompare(y.code) || x.bookingId.localeCompare(y.bookingId));
  return out.map(({ bookingId, time, place, source }) => ({ bookingId, time, place, source }));
}
/** ค่าเริ่มของผู้มาเอง: เวลา MEET ของโซน SELF แรกที่ใช้ได้ (ตาม sortOrder · ไม่มี ⇒ เวลาออก) · จุด = จุดนัดสินค้า ?? ชื่อโซน SELF ?? "" */
export function selfDefaultOf(input: Pick<ProposeInput, "departTime" | "meetingPoint" | "zones">): { time: string; place: string } {
  const dep = minOf(input.departTime);
  const first = [...input.zones].filter((z1) => usable(z1) && z1.kind === "SELF").sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))[0];
  const w = first && dep !== null ? pickupWindowFor(first, dep) : null;
  const time = w && w.kind === "MEET" && w.atMin >= 0 ? w.atHm : input.departTime;
  return { time, place: nonEmpty(input.meetingPoint) ?? oneLine(first?.name.th) };
}

// ═══════════════ สิ่งที่ลูกค้าได้รับแจ้ง (กติกาเดียวกับ pickupFactsOf · MJ-5 · มติรอบ 3 ข้อ 4) ═══════════════
/** รถเรียงตามเวลาจุดแรก → สร้างก่อน → id · การจองอยู่หลายรถ ⇒ รถแรก · ผลคือ bookingId → "เวลา|จุด" */
export function factsOfRuns(runs: readonly { id: string; createdAt: Date; stops: readonly RunStop[] }[]): Map<string, string> {
  const sorted = [...runs].sort((x, y) => (x.stops[0]?.time ?? "99:99").localeCompare(y.stops[0]?.time ?? "99:99") || x.createdAt.getTime() - y.createdAt.getTime() || x.id.localeCompare(y.id));
  const out = new Map<string, string>();
  for (const r of sorted) for (const s of r.stops) if (!out.has(s.bookingId)) out.set(s.bookingId, `${s.time}|${s.place}`);
  return out;
}
/** จำนวนการจอง (เฉพาะที่ยังขึ้นรถได้) ที่สิ่งที่ได้รับแจ้งเปลี่ยน: เวลา/จุดเปลี่ยน · เพิ่มเข้ารถ · เอาออก · ย้ายรถ ↔ มาเอง */
export function changedFacts(before: Map<string, string>, after: Map<string, string>, valid: ReadonlySet<string>): number {
  let n = 0;
  for (const id of new Set([...before.keys(), ...after.keys()])) if (valid.has(id) && before.get(id) !== after.get(id)) n++;
  return n;
}
