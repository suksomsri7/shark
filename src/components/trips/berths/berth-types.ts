// TRIPS L1.4 b1/b2 ▸ ชนิดข้อมูลของจอผังเตียง (ฉาก B1 B2 B3 · b2: B4 แยกเตียง/แชร์ · B4c ยืนยันแชร์ · B6 · ภาพ 08b) — ใช้ร่วมระหว่าง server action ของหน้า กับคอมโพเนนต์ฝั่ง client
//   🔴 ชนิดล้วน (ไม่มีโค้ดทำงาน) · ข้อมูลที่ส่งเข้า client ถูกตัดตามสิทธิ์ที่ฝั่งเซิร์ฟเวอร์แล้ว (เลขจอง · เพศรายเตียง · ไม่มี userId ของผู้ถือ)
//   🔴 วัน/เวลาจัดที่เซิร์ฟเวอร์ตามโซนเวลาของร้าน (ymd + hm) — client ใช้ชื่อวัน/เดือนจาก messages เท่านั้น

export type L10n = { th: string; en: string };
export type LocalAt = { ymd: string; hm: string };
export type SaleBerths = { free: number; state: "WHOLE_ONLY" | "NOT_READY" | "NEEDS_SHOP" | "OPEN" };
export type CabinSale = { canWhole: boolean; reason: null | "MAIN_BERTH_BLOCKED" | "TAKEN" | "PARTLY_HELD"; blockedBy?: "PLAN" | "PINNED"; berths: SaleBerths };
export type CabinShare = { mode: string; allowedSex: "M" | "F" | null; needsShop: boolean; why?: "UNKNOWN_SEX" | "SHOP_CONFIRM" | "UNSPECIFIED"; unknownSexOccupants: number | null; switchOn: boolean };

export type HoldC = {
  holdId: string;
  basketId: string | null;
  /** มีการจองผูกแล้ว (รอชำระของการจองที่ยืนยันไว้) — ยืนยันซ้ำจากผังไม่ได้ */
  hasBooking: boolean;
  /** เลขจอง — เฉพาะผู้มี trips.booking.view (บริการตั้ง null ให้แล้ว) */
  bookingCode: string | null;
  bookingId: string | null;
  purpose: string;
  expiresAt: string;
  expires: LocalAt;
  extendable: boolean;
  unitIds: string[];
  heldBy: string | null;
  heldAt: LocalAt | null;
  quoted: { pax: { paxTypeId: string; qty: number }[]; payableMinor: number } | null;
};
export type BerthC = {
  unitId: string;
  code: string;
  bedKind: string;
  status: string;
  blockedReason?: "PLAN" | "PINNED";
  holdId?: string;
  booking?: { bookingId: string; code: string };
  /** เฉพาะผู้มี trips.passenger.view */
  shareSex?: string | null;
};
export type CabinC = {
  cabinId: string;
  code: string;
  cabinTypeId: string;
  typeName: L10n;
  bedType: string;
  sellPerBerth: boolean;
  nMain: number;
  nExtra: number;
  sale: CabinSale;
  share: CabinShare;
  berths: BerthC[];
};
export type DeckC = { deckId: string; name: L10n; cabins: CabinC[] };
export type PaxTypeC = { id: string; code: string; label: L10n; countsCapacity: boolean };
export type Can = { hold: boolean; release: boolean; extend: boolean; confirm: boolean; viewBookings: boolean; viewPassengers: boolean };
export type BerthMapC = {
  header: {
    departureId: string;
    productId: string;
    optionId: string | null;
    title: L10n;
    status: string;
    start: LocalAt;
    end: LocalAt;
    vesselName: L10n;
    version: number | null;
    versionId: string;
    tz: string;
    homePort: string | null;
  };
  summary: { total: number; sold: number; held: number; free: number; blocked: number; freeCabins: number; sharedOpen: { cabinId: string; cabinCode: string; freeBerths: number; needsShop: boolean; allowedSex: "M" | "F" | null }[] };
  decks: DeckC[];
  holds: Record<string, HoldC>;
  paxTypes: PaxTypeC[];
  holdDurations: { holdMinutes: number | null; shopConfirmHours: number | null };
  can: Can;
  /** ราคาตั้งต่อคน (previewCabinPrices) ต่อประเภทเคบิน → ประเภทคน (null = ไม่มีราคา) · ไม่มีสิทธิ์/อ่านไม่ได้ ⇒ null */
  prices: { currency: string; byType: Record<string, Record<string, number | null>> } | null;
  /** เวลาเซิร์ฟเวอร์ตอนโหลด (นาฬิกานับถอยหลังชดเชยเวลาเครื่องหลัง mount) */
  nowIso: string;
  now: LocalAt;
};

export type Fail = { ok: false; code: string; messageTh?: string; reason?: string; details?: Record<string, unknown> };
export type ShareWhy = "UNKNOWN_SEX" | "SHOP_CONFIRM" | "UNSPECIFIED";
export type LoadResult = { ok: true; map: BerthMapC } | Fail;

export type ShareSex = "M" | "F" | "X";
/**
 * กลุ่มห้องที่เลือกในกล่องจอง (หนึ่งห้อง) — เซิร์ฟเวอร์รวมเหมาเคบินเป็นบรรทัดตามประเภทเคบินเอง · แยกเตียง (b2) = หนึ่งบรรทัดต่อห้อง
 * 🔴 berthSex = ข้อมูลส่วนบุคคล (§4.7): อยู่ในหน่วยความจำของกล่องจองแล้วส่งไป action ถือ/จองเลยเท่านั้น — ไม่ส่งตอนขอราคา · ไม่ลง URL/storage/log/data-*
 */
export type CabinPick = {
  cabinId: string;
  pax: { paxTypeId: string; qty: number }[];
  extraUnitIds: string[];
  extraPaxTypeId?: string;
  /** b2: แยกเตียง (เตียงหลักที่เลือกของห้องนี้) */
  mode?: "BERTH";
  unitIds?: string[];
  berthSex?: { unitId: string; sex: ShareSex }[];
  confirmShare?: true;
};
export type SplitC = {
  bookings: number;
  repeatedFees: { name: string; perBookingMinor: number; extraBookings: number; repeatedMinor: number }[];
  groupRulesLost: { kind: string; estimatedLostMinor: number }[];
  promoSingleBooking: boolean;
};
export type QuoteC = {
  ok: true;
  quoteId: string;
  expiresAt: string;
  currency: string;
  payableMinor: number;
  /** บรรทัดต่อการจอง (ประเภทเคบิน) — รหัสห้อง + ยอดรวมรายการของบรรทัด */
  lines: { cabinCodes: string[]; amountMinor: number; items: { label: string; qty: number; amountMinor: number }[]; /** ลายนิ้วมือราคาของบรรทัด (บริการ · ใช้เทียบตอนถือทีละห้อง) */ fingerprint: string }[];
  split: SplitC | null;
  needsAck: boolean;
};
export type QuoteResult = QuoteC | Fail;
export type HoldResult = { ok: true; holdIds: string[]; basketId: string | null; expires: LocalAt } | Fail;
export type ExtendResult = { ok: true; holdId: string; expires: LocalAt } | Fail;
export type ReleaseResult = { ok: true } | Fail;
/** เตรียมยืนยัน: ราคาปัจจุบันของ hold ในตะกร้าเดียวกัน เทียบยอดตอนถือ */
export type PrepareResult =
  | { ok: true; quoteId: string; currency: string; payableMinor: number; previousMinor: number | null; holdIds: string[]; cabinCodes: string[]; needsAck: boolean; split: SplitC | null; needsExtraPax: string[]; /** ที่ถือของรอบอื่นในตะกร้าเดียวกัน (> 0 ⇒ ยืนยันจากผังนี้ไม่ได้) */ otherHolds: number }
  | Fail;
export type BookResult = { ok: true; bookings: { bookingId: string; code: string; status: string }[] } | Fail;
