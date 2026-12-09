// ─────────────────────────────────────────────────────────────
// trips/ops-core.ts — ส่วนบริสุทธิ์ของเช็กอินหน้างาน + ลิงก์ทีมงาน (RUN TRIPS T1.5 รอบ a1)
// ใบ ledger/trips-briefs/T1.5.md §2 §4 §5 + มติผู้คุม รอบ 1 (MINOR 8 9 12) · รอบ 2 (SN-1…SN-8 · ข้อ 1–9 ก–ง) · รอบ 3 (D1 D2)
// 🔴 ไม่มี I/O · ไม่มีเงิน · ไม่มีการเปลี่ยนสถานะการจอง — ตัดสินผลของเหตุการณ์จาก "ข้อเท็จจริงใต้ล็อก" ที่ผู้เรียกส่งมาเท่านั้น
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import enMessages from "@/messages/en/trips.json";
import thMessages from "@/messages/th/trips.json";

/** ≤ 200 เหตุการณ์ต่อคำขอ (มติรอบ 2 ข้อ 4) */
export const CHECKIN_EVENTS_MAX = 200;
/** รูปคีย์เหตุการณ์ที่เครื่องสร้าง (SN-4) — ตรงกับ CHECK ของฐาน */
export const CHECKIN_EVENT_KEY_RE = /^[A-Za-z0-9:_-]{8,120}$/;
/** สถานะที่เช็กอินได้ (ใบ §4) */
export const CHECKIN_BOOKING_STATUSES = ["CONFIRMED", "PART_PAID", "PAID"] as const;
/** รายการที่นับเป็นที่นั่งของการจอง (SN-8 · มติรอบ 2 ข้อ 6 — ทารกที่ไม่มีที่นั่งไม่นับ) */
export const CHECKIN_SEAT_KINDS = ["SEAT", "BERTH", "CABIN"] as const;
export const CHECKIN_RESULTS = ["APPLIED", "DUPLICATE", "NO_EFFECT", "LATE_AFTER_CLOSE", "REJECTED"] as const;
export type CheckinResult = (typeof CHECKIN_RESULTS)[number];
/** เหตุของผลต่อเหตุการณ์ (รหัสคงที่ · ข้อความอยู่ใน messages/{th,en}/trips.json → ops.reasons) */
export const CHECKIN_REASONS = [
  "WRONG_DEPARTURE", // พนักงาน: การจองของรอบอื่นในหน่วยเดียวกัน (ผลบอกวันที่ของการจองนั้น)
  "NOT_THIS_TRIP", // ผู้ถือลิงก์: ไม่ใช่การจองของรอบนี้ (ไม่บอกวันที่ · MINOR 9)
  "BOOKING_NOT_FOUND", // ไม่พบในหน่วยนี้ (รวมร้านอื่น/หน่วยอื่น — ไม่บอกอะไรเพิ่ม)
  "INVALID_QR", // QR ตรวจลายเซ็นไม่ผ่าน (ปลอม/ร้านอื่น)
  "QR_NOT_SUPPORTED", // ทางนี้ไม่มีตัวตรวจ QR (ต้องผ่าน platform/trips-crew)
  "BOOKING_CANCELLED", // CANCELLED / EXPIRED
  "BOOKING_NOT_CONFIRMED", // HOLD / PENDING
  "BOOKING_ENDED", // TRAVELLED / NO_SHOW (รอบ a2)
  "REFUND_PENDING", // มีคำขอคืนเงินเปิด (วอเชอร์ถูกระงับ CC :715)
  "DEPARTURE_CANCELLED",
  "STALE_EPOCH", // NO_EFFECT: เหตุการณ์ก่อนการยกเลิกเช็กอินครั้งล่าสุด (MINOR 8)
  "BAD_EPOCH", // REJECTED: epoch มากกว่าของเซิร์ฟเวอร์ (มติรอบ 2 ข้อ 5)
  "NOT_HIGHER", // NO_EFFECT: ไม่มากกว่าค่าเดิม (รวมแบบ max)
  "DEPARTURE_CLOSED", // LATE_AFTER_CLOSE
] as const;
export type CheckinReason = (typeof CHECKIN_REASONS)[number];

/** รหัสผลพลาดทั้งคำขอ (SN-3 · SN-5 · SN-6) */
export const OPS_FAIL_CODES = ["VALIDATION", "NOT_FOUND", "FORBIDDEN", "STALE", "STATE_CONFLICT", "BUSY", "RATE_LIMITED", "LINK_GONE", "UNAUTHORIZED"] as const;
export type OpsFailCode = (typeof OPS_FAIL_CODES)[number];
/** เหตุที่ลิงก์ใช้ไม่ได้ (จอรอบ b แยกข้อความ · 12b-guide §5) */
export const CREW_LINK_DEAD_REASONS = ["EXPIRED", "REVOKED", "CANCELLED", "INVALID"] as const;
export type CrewLinkDeadReason = (typeof CREW_LINK_DEAD_REASONS)[number];
export type OpsFail = { ok: false; code: OpsFailCode; message: string; details?: Record<string, unknown> };
export type OpsLocale = "th" | "en";

type OpsMessages = { errors: Record<string, string>; reasons: Record<string, string> };
const MSG: Record<OpsLocale, OpsMessages> = {
  th: (thMessages as unknown as { ops: OpsMessages }).ops,
  en: (enMessages as unknown as { ops: OpsMessages }).ops,
};
/** ข้อความของรหัส (ไทยภาษาคนทั่วไป / อังกฤษ) — ไม่มีชื่อโดเมน · ไม่มีค่าที่ผู้ใช้ส่งมา */
export function opsMessage(code: string, locale: OpsLocale = "th"): string {
  const m = MSG[locale] ?? MSG.th;
  return m.errors[code] ?? m.reasons[code] ?? m.errors.BUSY ?? code;
}
export function opsFail(code: OpsFailCode, details?: Record<string, unknown>, locale: OpsLocale = "th"): OpsFail {
  const reason = typeof details?.reason === "string" ? details.reason : null;
  const m = MSG[locale] ?? MSG.th;
  return { ok: false, code, message: (reason && m.errors[reason]) || opsMessage(code, locale), ...(details ? { details } : {}) };
}
export const isOpsFail = (x: unknown): x is OpsFail => typeof x === "object" && x !== null && (x as { ok?: unknown }).ok === false;

// ═══════════════ รูปคำขอ (zod strict · รูปผิดข้อเดียว ⇒ ปฏิเสธทั้งคำขอ · มติรอบ 2 ข้อ 4) ═══════════════
const ID = z.string().trim().min(1).max(128);
const INT4 = 2_147_483_647;
export const checkinEventSchema = z
  .strictObject({
    eventKey: z.string().regex(CHECKIN_EVENT_KEY_RE),
    bookingId: ID.optional(),
    qr: z.string().min(1).max(80).optional(),
    paxCount: z.number().int().min(0).max(999),
    deviceId: z.string().min(1).max(64),
    epoch: z.number().int().min(0).max(INT4),
    deviceAt: z.iso.datetime({ offset: true }).optional(),
    kind: z.literal("CHECKIN").optional(),
  })
  .refine((e) => (e.bookingId === undefined) !== (e.qr === undefined), { message: "bookingId xor qr", path: ["bookingId"] });
export type CheckinEventInput = z.output<typeof checkinEventSchema>;
export const checkinEventsSchema = z.array(checkinEventSchema).min(1).max(CHECKIN_EVENTS_MAX);
export const recordCheckinInput = z.strictObject({ departureId: ID, events: checkinEventsSchema });
/** MJ-3 (ข) มติรอบ 5: ทางลิงก์ ≤ 50 เหตุการณ์ต่อคำขอ (คิวในเครื่องส่งหลายก้อนได้) · ทางพนักงานคง 200 */
export const CREW_CHECKIN_EVENTS_MAX = 50;
export const crewCheckinInput = z.strictObject({ events: z.array(checkinEventSchema).min(1).max(CREW_CHECKIN_EVENTS_MAX) });
/** MJ-3 (ก) เพดานสะสมต่อลิงก์: เหตุการณ์ ≤ max(500, 10 × ที่นั่งของรอบ) · บันทึกไกด์ ≤ 20 แถว — เกิน ⇒ RATE_LIMITED reason LINK_QUOTA */
export const CREW_LINK_EVENTS_FLOOR = 500;
export const CREW_LINK_EVENTS_PER_SEAT = 10;
export const CREW_LINK_REPORTS_MAX = 20;
export const crewLinkEventCap = (seats: number): number => Math.max(CREW_LINK_EVENTS_FLOOR, CREW_LINK_EVENTS_PER_SEAT * Math.max(0, Math.trunc(seats)));
export const undoCheckinInput = z.strictObject({
  bookingId: ID,
  paxCount: z.number().int().min(0).max(999),
  expectedCheckedInPax: z.number().int().min(0).max(999),
  eventKey: z.string().regex(CHECKIN_EVENT_KEY_RE),
  deviceId: z.string().min(1).max(64).optional(),
});
export const CREW_ROLES = ["GUIDE", "DRIVER"] as const;
export type CrewRole = (typeof CREW_ROLES)[number];
export const issueCrewLinkInput = z
  .strictObject({ departureId: ID, role: z.enum(CREW_ROLES), vehicleRunId: ID.optional() })
  .refine((v) => (v.role === "DRIVER") === (v.vehicleRunId !== undefined), { message: "DRIVER ⇔ vehicleRunId", path: ["vehicleRunId"] });
export const revokeCrewLinkInput = z.strictObject({ crewLinkId: ID });
export const departureRefInput = z.strictObject({ departureId: ID });
/** บันทึกไกด์ (มติรอบ 3 D2): ข้อความละ ≤ 500 ตัว · อย่างน้อยหนึ่งช่อง หรือส่งเปล่าได้ (สรุปตัวเลขอย่างเดียว) */
export const CREW_REPORT_TEXT_MAX = 500;
const REPORT_TEXT = z.string().max(CREW_REPORT_TEXT_MAX * 2).optional();
export const crewReportInput = z.strictObject({ incident: REPORT_TEXT, equipment: REPORT_TEXT });
export const staffCrewReportInput = z.strictObject({ departureId: ID, incident: REPORT_TEXT, equipment: REPORT_TEXT });
/** ข้อความบันทึก: ตัดช่องว่างหัวท้าย · ลบอักขระควบคุม (ยกเว้นขึ้นบรรทัด) · ว่าง ⇒ null · เกิน 500 ตัว (code point) ⇒ undefined (= ผิดรูป) */
export function cleanReportText(v: string | undefined): string | null | undefined {
  if (v === undefined) return null;
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim();
  if (!t) return null;
  return [...t].length <= CREW_REPORT_TEXT_MAX ? t : undefined;
}

/** NT-6: ข้อความบันทึกยาวเกินเพดานของ zod ⇒ reason NOTE_TOO_LONG (เหมือนเกิน 500 หลังทำความสะอาด) */
export function reportTooLong(e: z.ZodError): boolean {
  return e.issues.some((i) => i.code === "too_big" && (i.path[0] === "incident" || i.path[0] === "equipment"));
}
/** MN-8: เลขไทย (๐–๙) ⇒ เลขอารบิก ก่อนตรวจเบอร์/อีเมล — ตัวกรองเป็นตัวช่วย ไม่ใช่การรับประกัน (จอแสดงเป็นข้อความธรรมดาเท่านั้น) */
export const thaiDigitsToArabic = (s: string): string => s.replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));

/** ปัญหารูปคำขอ ⇒ รายชื่อช่อง (ไม่สะท้อนค่า) */
export function fieldsOf(e: z.ZodError): string[] {
  return [...new Set(e.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10);
}

// ═══════════════ ตัดสินผลของเหตุการณ์ (ข้อเท็จจริงใต้ล็อก) ═══════════════
export type CheckinFacts = {
  /** การจองอยู่ในรอบนี้ของหน่วยนี้ (ใต้ล็อก) */
  status: string;
  seats: number;
  checkedInPax: number;
  checkinEpoch: number;
  refundOpen: boolean;
  departureCancelled: boolean;
  departureClosed: boolean;
};
export type CheckinDecision = { result: Exclude<CheckinResult, "DUPLICATE">; reason: CheckinReason | null; next: number };
/**
 * ผลของ CHECKIN หนึ่งรายการ (ใบ §4 · MINOR 8 · มติรอบ 2 ข้อ 5–6 · M7):
 *   รอบปิดแล้ว ⇒ LATE_AFTER_CLOSE (ไม่เปลี่ยนการจอง) → รอบยกเลิก/สถานะ/คำขอคืนเงิน ⇒ REJECTED → epoch มากกว่า ⇒ REJECTED BAD_EPOCH →
 *   epoch น้อยกว่า ⇒ NO_EFFECT STALE_EPOCH → ค่าใหม่ = max(เดิม, min(paxCount, ที่นั่ง)) · ไม่มากขึ้น ⇒ NO_EFFECT
 */
export function decideCheckin(f: CheckinFacts, ev: { paxCount: number; epoch: number }): CheckinDecision {
  const keep = f.checkedInPax;
  if (f.departureClosed) return { result: "LATE_AFTER_CLOSE", reason: "DEPARTURE_CLOSED", next: keep };
  if (f.departureCancelled) return { result: "REJECTED", reason: "DEPARTURE_CANCELLED", next: keep };
  const sb = statusBlockOf(f.status);
  if (sb) return { result: "REJECTED", reason: sb, next: keep };
  if (f.refundOpen) return { result: "REJECTED", reason: "REFUND_PENDING", next: keep };
  if (ev.epoch > f.checkinEpoch) return { result: "REJECTED", reason: "BAD_EPOCH", next: keep };
  if (ev.epoch < f.checkinEpoch) return { result: "NO_EFFECT", reason: "STALE_EPOCH", next: keep };
  const want = Math.min(Math.max(0, ev.paxCount), Math.max(0, f.seats));
  return want > keep ? { result: "APPLIED", reason: null, next: want } : { result: "NO_EFFECT", reason: "NOT_HIGHER", next: keep };
}
/** สถานะที่เช็กอิน/ยกเลิกเช็กอินไม่ได้ ⇒ เหตุ · ได้ ⇒ null */
export function statusBlockOf(status: string): CheckinReason | null {
  if ((CHECKIN_BOOKING_STATUSES as readonly string[]).includes(status)) return null;
  if (status === "CANCELLED" || status === "EXPIRED") return "BOOKING_CANCELLED";
  if (status === "HOLD" || status === "PENDING") return "BOOKING_NOT_CONFIRMED";
  return "BOOKING_ENDED";
}

/**
 * ป้ายค้างชำระ (OQ191 · มติรอบ 2 ข้อ 8): boolean เท่านั้น — เอเจนซี่เป็นผู้เก็บเงิน ⇒ false (ลูกค้าไม่ได้ค้างกับร้าน)
 * ยอดที่ต้องจ่าย = gross − ส่วนลด − ส่วนลดเอเจนซี่ (สูตรเดียวกับใบรายชื่อ T1.4) · เฉพาะสถานะที่ยังมียอดให้จ่าย
 */
export function unpaidOf(b: { status: string; collectMode: string; grossSatang: number; discountSatang: number; agentDiscountSatang: number; paidSatang: number }): boolean {
  if (b.collectMode === "AGENT") return false;
  if (b.status !== "CONFIRMED" && b.status !== "PART_PAID") return false;
  return b.grossSatang - b.discountSatang - b.agentDiscountSatang - b.paidSatang > 0;
}

/** คำนำหน้าชื่อที่ตัดทิ้งก่อนย่อ (MN-9) */
const NAME_TITLES: ReadonlySet<string> = new Set(["นาย", "นาง", "นางสาว", "น.ส.", "ด.ช.", "ด.ญ.", "เด็กชาย", "เด็กหญิง", "mr", "mr.", "mrs", "mrs.", "ms", "ms.", "miss", "dr", "dr."]);
const SHORT_NAME_MAX = 12;
/**
 * ชื่อผู้จองแบบย่อที่เซิร์ฟเวอร์ (มติรอบ 2 ข้อ ง · MN-9): ตัดคำนำหน้า → คำแรก + อักษรแรกของคำที่สอง + "." ·
 * มีคำที่มีตัวเลข ≥ 3 ตัว หรือมี "@" (เบอร์/อีเมลในช่องชื่อ) ⇒ null · ไม่มีชื่อ ⇒ null · คำเดียวยาวเกิน 12 ตัว ⇒ ตัด + "…" (มติรอบ 7 ข้อ 9)
 */
export function shortNameOf(name: string | null | undefined): string | null {
  if (typeof name !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const raw = name.replace(/[\u0000-\u001f\u007f]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (raw.some((w) => w.includes("@") || (thaiDigitsToArabic(w).match(/\d/g) ?? []).length >= 3)) return null;
  const parts = raw.filter((w, i) => !(i < raw.length - 1 && NAME_TITLES.has(w.toLowerCase())));
  const first = parts[0];
  if (!first) return null;
  const second = parts[1];
  const initial = second ? [...second][0] : undefined;
  if (initial) return `${[...first].slice(0, 40).join("")} ${initial}.`;
  // มติผู้คุม รอบ 7 ข้อ 9 (นักล่า MINOR-4): ชื่อที่ไม่มีช่องว่าง (ชื่อเต็มติดกัน/นามแฝงยาว) ต้องถูกย่อด้วย ⇒ ≤ 12 ตัวอักษร + "…"
  const chars = [...first];
  return chars.length > SHORT_NAME_MAX ? `${chars.slice(0, SHORT_NAME_MAX).join("")}…` : first;
}

/** อายุลิงก์ทีมงาน = endsAt + crewLinkHours (ใบ §5 · OQ188) */
export const CREW_LINK_HOURS_KEY = "trips.ops.crewLinkHours";
export const CREW_LINK_HOURS_DEFAULT = 24;
export function crewLinkExpiry(endsAt: Date, hours: number): Date {
  return new Date(endsAt.getTime() + hours * 3_600_000);
}
/** สถานะลิงก์ ณ เวลา now (เพิกถอน > หมดอายุ > รอบยกเลิก) — null = ใช้ได้ */
export function crewLinkDeadReason(l: { revokedAt: Date | null; expiresAt: Date }, departureStatus: string | null, now: Date): CrewLinkDeadReason | null {
  if (l.revokedAt) return "REVOKED";
  if (l.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  if (departureStatus === null) return "INVALID";
  if (departureStatus === "CANCELLED") return "CANCELLED";
  return null;
}
/** เส้นทางหน้าลิงก์ทีมงาน (ไม่มีชื่อโดเมน · โทเค็นอยู่ใน fragment เท่านั้น · SN-7) */
export const crewPath = (shopSlug: string) => `/crew/${encodeURIComponent(shopSlug)}`;
export const crewUrlOf = (shopSlug: string, token: string) => `${crewPath(shopSlug)}#k=${token}`;
/** โทเค็นลิงก์ที่รับเข้ามา (base64url 32 ไบต์ = 43 ตัว · รับช่วงกว้างเล็กน้อยแต่ไม่ยาวผิดปกติ) */
export const CREW_TOKEN_RE = /^[A-Za-z0-9_-]{22,128}$/;
