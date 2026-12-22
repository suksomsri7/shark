// ─────────────────────────────────────────────────────────────
// agency/allotment-core.ts — ส่วนบริสุทธิ์ของโควตาเอเจนซี่ (RUN TRIPS A1.4a1 · ใบสั่ง ledger/trips-briefs/A1.4.md §1.1 §1.4–§1.6 §5.3–§5.4 · มติ §9–§11)
//   ค่าคงที่ป้องกันระบบ · normalize แม่แบบ/หยุดขาย · ช่วงซ้อน · รวมค่าตั้ง + แม่แบบ → AgentSellPolicy (+ ป้ายที่มา Q-11) · แปลงรหัสปฏิเสธของ trips → AgencyFail (H5)
// 🔴 บริสุทธิ์: ไม่มี I/O · ไม่อ่านนาฬิกาเครื่อง · import type + ไฟล์บริสุทธิ์ของ agency เท่านั้น
// 🔴 ค่าธุรกิจ (A16–A20 · X24) มาจากค่าตั้งที่ผู้เรียก resolve แล้ว — ค่าคงที่ที่นี่ = ขอบรับอินพุต/ป้องกันระบบ (ไม่ใช่ตัวเลขธุรกิจ)
// ─────────────────────────────────────────────────────────────
import type { AgencyErrorCode } from "./accounts-core";
import { dateRangesOverlap } from "./rates-core";

// ═══════════════ ค่าคงที่ ═══════════════
/** ป้องกันระบบของผู้กระทำ AGENT (แบบ AGENT_AUTH_LIMITS · ใช้รอบ a2) — ไม่ใช่ค่าธุรกิจ */
export const AGENT_SELL_LIMITS = { holdsPerHour: 120 } as const;
/** ขอบรับอินพุตของบริการร้าน (§5.4) · สร้างทันทีตอนบันทึกแม่แบบเฉพาะรอบภายใน applyAheadDays วัน (§1.3) */
export const QUOTA_LIMITS = {
  qtyPerSlotMax: 500,
  releaseDaysMax: 365,
  holdHoursMin: 1,
  holdHoursMax: 720,
  applyAheadDays: 31,
  readDeparturesMax: 62,
  reasonMax: 200,
  /** ไม่มี T8 (ปิดสร้างล่วงหน้า) ⇒ งานสร้างมองไปข้างหน้าไม่เกินนี้ (ค่าทางเทคนิค) */
  horizonFallbackDays: 365,
} as const;
/** ช่องทางของเอเจนซี่ (หยุดขายระบุช่องทางได้เฉพาะชุดนี้ · CHANNEL_NOT_AGENT) */
export const AGENT_CHANNELS = ["AGENT_PORTAL", "AGENT_LINK", "AGENT_API"] as const;
export type AgentChannel = (typeof AGENT_CHANNELS)[number];
/** เหตุ (reason) ของบริการร้าน §5.4 — อยู่ที่ `reason` ของ AgencyFail (H5 · รหัสใช้ชุด AGENCY_ERROR_CODES เท่านั้น) */
export const QUOTA_REASONS = ["BLOCK_OVERLAP", "ACCOUNT_NOT_ACTIVE", "SCOPE_REQUIRED", "CHANNEL_NOT_AGENT", "BAD_RANGE", "AGENT_NOT_IN_UNIT", "SUPPLIER_NOT_WIRED"] as const; // SUPPLIER_NOT_WIRED = S1.1c m3 (S1.2 ถอด)
export type QuotaReason = (typeof QUOTA_REASONS)[number];
/** คีย์ค่าตั้งที่ประกอบ AgentSellPolicy (A16 A17 A18 A19 A20 X24) */
export const SELL_POLICY_KEYS = {
  holdDuration: "agency.hold.duration",
  maxConcurrent: "agency.hold.maxConcurrent",
  releaseDays: "agency.quota.releaseDaysBefore",
  requestHours: "agency.quota.requestResponseHours",
  freeSale: "agency.quota.freeSale",
  requestFirst: "agency.quota.requestFirst",
} as const;
export const SELL_POLICY_KEY_LIST: string[] = Object.values(SELL_POLICY_KEYS);

// ═══════════════ แม่แบบ ═══════════════
export type BlockShape = {
  id?: string;
  agentAccountId: string;
  productId: string;
  optionId: string | null;
  qtyPerSlot: number;
  releaseDaysBefore: number | null;
  requestFirst: boolean | null;
  freeSale: boolean | null;
  holdHours: number | null;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
};
/** ช่วงวันใช้ได้ถูกต้อง (ไม่มีขอบ = เปิด) */
export const blockRangeOk = (b: Pick<BlockShape, "validFrom" | "validTo">): boolean => b.validFrom === null || b.validTo === null || b.validFrom <= b.validTo;
/**
 * แม่แบบของเอเจนซี่×สินค้า×ตัวเลือกเดียวกันห้ามช่วงซ้อน (BLOCK_OVERLAP · หนี้ O3) — เทียบเฉพาะแม่แบบที่เปิดอยู่ (ไม่นับตัวเอง)
 * "ช่วงพิเศษ · ไม่มีโควตา" = สองแม่แบบเว้นช่วงนั้น · คืนแม่แบบที่ชนตัวแรก หรือ null
 */
type OverlapShape = Pick<BlockShape, "id" | "agentAccountId" | "productId" | "optionId" | "validFrom" | "validTo" | "active">;
export function overlappingBlock<T extends OverlapShape>(b: OverlapShape, others: readonly T[]): T | null {
  if (!b.active) return null;
  for (const o of others) {
    if (!o.active || (b.id !== undefined && o.id === b.id)) continue;
    if (o.agentAccountId !== b.agentAccountId || o.productId !== b.productId || o.optionId !== b.optionId) continue;
    if (dateRangesOverlap(b.validFrom, b.validTo, o.validFrom, o.validTo)) return o;
  }
  return null;
}
/** วันอยู่ในช่วงของแม่แบบ */
export const blockCovers = (b: Pick<BlockShape, "validFrom" | "validTo">, ymd: string): boolean => (b.validFrom === null || b.validFrom <= ymd) && (b.validTo === null || ymd <= b.validTo);
/** ช่วงวันที่งาน/การบันทึกต้องสร้างให้: [max(validFrom, today), min(validTo, today + horizon)] · ว่าง ⇒ null */
export function blockWindow(b: Pick<BlockShape, "validFrom" | "validTo">, today: string, horizonEnd: string): { from: string; to: string } | null {
  const from = b.validFrom !== null && b.validFrom > today ? b.validFrom : today;
  const to = b.validTo !== null && b.validTo < horizonEnd ? b.validTo : horizonEnd;
  return from <= to ? { from, to } : null;
}

// ═══════════════ หยุดขาย (§1.6) ═══════════════
export type StopSellShape = { agentAccountId: string | null; productId: string | null; slotId: string | null; channel: string | null; from: Date; to: Date | null };
/** ตรวจมิติของแถวหยุดขาย: อย่างน้อยรอบหรือสินค้า · ช่องทาง AGENT_* หรือ null · to > from — ผิด ⇒ เหตุ */
export function stopSellError(s: StopSellShape): QuotaReason | null {
  if (s.productId === null && s.slotId === null) return "SCOPE_REQUIRED";
  if (s.channel !== null && !(AGENT_CHANNELS as readonly string[]).includes(s.channel)) return "CHANNEL_NOT_AGENT";
  if (s.to !== null && s.to.getTime() <= s.from.getTime()) return "BAD_RANGE";
  return null;
}
/** แถวเปิดที่มิติเหมือนกันทุกช่อง (agentAccountId · productId · slotId · channel) = สร้างซ้ำ ⇒ replayed */
export const sameStopSellScope = (a: Pick<StopSellShape, "agentAccountId" | "productId" | "slotId" | "channel">, b: Pick<StopSellShape, "agentAccountId" | "productId" | "slotId" | "channel">): boolean =>
  a.agentAccountId === b.agentAccountId && a.productId === b.productId && a.slotId === b.slotId && a.channel === b.channel;

// ═══════════════ นโยบายขายของเอเจนซี่ (§5.3 AgentSellPolicy · Q-11 ค่าในแม่แบบชนะค่าตั้ง) ═══════════════
export type AgentSellPolicy = {
  agentAccountId: string;
  tierId: string | null;
  freeSale: boolean;
  requestFirst: boolean;
  holdMinutes: number;
  requestHours: number;
  maxSeats: number;
  releaseDays: number;
};
export type PolicySource = "BLOCK" | "SETTING";
export type SourcedValue<T> = { value: T; source: PolicySource };
export type SourcedPolicy = {
  freeSale: SourcedValue<boolean>;
  requestFirst: SourcedValue<boolean>;
  holdMinutes: SourcedValue<number>;
  requestHours: SourcedValue<number>;
  maxSeats: SourcedValue<number>;
  releaseDays: SourcedValue<number>;
};
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const nonNegInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const posInt = (v: unknown): v is number => nonNegInt(v) && v > 0;
/**
 * รวมแม่แบบ (ถ้ามี) + ค่าตั้งที่ resolve แล้ว → นโยบาย + ป้ายที่มา · ค่าตั้งเป็นชั่วโมง/วัน ⇒ แปลงเป็นนาทีที่นี่ (ตัวโหลด · หนี้ N-9) ·
 * ค่าตั้งผิดรูป ⇒ null (ผู้เรียกคืน VALIDATION SETTINGS_INVALID)
 */
export function sellPolicyOf(
  acc: { id: string; tierId: string | null },
  productType: string,
  block: Pick<BlockShape, "freeSale" | "requestFirst" | "holdHours" | "releaseDaysBefore"> | null,
  values: Readonly<Record<string, unknown>>,
): { policy: AgentSellPolicy; sources: SourcedPolicy } | null {
  const dur = values[SELL_POLICY_KEYS.holdDuration];
  const cap = values[SELL_POLICY_KEYS.maxConcurrent];
  const rel = values[SELL_POLICY_KEYS.releaseDays];
  const reqH = values[SELL_POLICY_KEYS.requestHours];
  const fs = values[SELL_POLICY_KEYS.freeSale];
  const rf = values[SELL_POLICY_KEYS.requestFirst];
  if (!isRec(dur) || !isRec(cap) || !nonNegInt(rel) || !posInt(reqH) || typeof fs !== "boolean" || typeof rf !== "boolean") return null;
  const lab = productType === "LIVEABOARD";
  const settingHold = lab ? (posInt(dur.liveaboardDays) ? dur.liveaboardDays * 1440 : null) : posInt(dur.tourHours) ? dur.tourHours * 60 : null;
  if (settingHold === null || !nonNegInt(cap.tourSeats)) return null;
  const pick = <T>(b: T | null | undefined, s: T): SourcedValue<T> => (b !== null && b !== undefined ? { value: b, source: "BLOCK" } : { value: s, source: "SETTING" });
  const sources: SourcedPolicy = {
    freeSale: pick(block?.freeSale, fs),
    requestFirst: pick(block?.requestFirst, rf),
    holdMinutes: pick(block?.holdHours != null ? block.holdHours * 60 : null, settingHold),
    requestHours: { value: reqH, source: "SETTING" },
    maxSeats: { value: cap.tourSeats, source: "SETTING" },
    releaseDays: pick(block?.releaseDaysBefore, rel),
  };
  return {
    policy: {
      agentAccountId: acc.id,
      tierId: acc.tierId,
      freeSale: sources.freeSale.value,
      requestFirst: sources.requestFirst.value,
      holdMinutes: sources.holdMinutes.value,
      requestHours: sources.requestHours.value,
      maxSeats: sources.maxSeats.value,
      releaseDays: sources.releaseDays.value,
    },
    sources,
  };
}

// ═══════════════ รหัสปฏิเสธของ trips → AgencyFail (H5) ═══════════════
/**
 * รหัส trips (SellErrorCode) + details.reason → { code ใน AGENCY_ERROR_CODES, reason } — เหตุ/รหัสที่ไม่อยู่ในรายการของ agency อยู่ที่ reason:
 * STATE_CONFLICT STALE ⇒ STALE · STATE_CONFLICT อื่น ⇒ BAD_STATE reason · SOLD_OUT/SLOT_CLOSED/CUTOFF_PASSED/… ⇒ BAD_STATE reason = รหัส
 */
export function agencyFailOfTrips(code: string, reason?: unknown): { code: AgencyErrorCode; reason?: string } {
  const r = typeof reason === "string" ? reason : undefined;
  if (code === "NOT_FOUND" || code === "HOLD_NOT_FOUND") return { code: "NOT_FOUND" };
  if (code === "FORBIDDEN") return { code: "FORBIDDEN", reason: r };
  if (code === "VALIDATION") return { code: "VALIDATION", reason: r };
  if (code === "BUSY" || code === "RATE_LIMITED") return { code: "BUSY", reason: code };
  if (code === "STATE_CONFLICT" && r === "STALE") return { code: "STALE", reason: "STALE" };
  if (code === "STATE_CONFLICT") return { code: "BAD_STATE", reason: r ?? code };
  return { code: "BAD_STATE", reason: code };
}
