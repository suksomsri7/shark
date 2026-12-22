// output.ts — ชั้นที่สองของคำตอบทุก op งานบุคคล (HRAPI-0 รอบแก้ · F7) — หลัง serialize.ts · ใช้ทั้ง REST และเครื่องมือ
//
// HRAPI-1-FIX: + `body` (เนื้อบันทึก) · `…reasonCode` (รหัสเหตุผล) · `lineNotify` `lineName` … (LINE) — ค่าตั้งแจ้งเตือน LINE เปิดเป็นชื่อที่ settings.get
// HRAPI-9-FIX: + `contentBase64` (เนื้อไฟล์ — ตัวกรองชื่อช่องมองไม่เห็นข้างใน) เปิดได้เฉพาะ op ดาวน์โหลด (กติกาใน op.ts)
// ชื่อช่องในรายการนี้ถูกตัดออกจากคำตอบเสมอ เว้นแต่ op ประกาศชื่อนั้นตรงตัวใน `hr.exposes` · ชุด NEVER ประกาศก็ไม่ได้ (โหลดทะเบียนไม่ขึ้น)
const BLOCKED =
  /^(nationalId|citizenId|taxId|sso(No|Number)|bank\w*|accountNo|accountNumber|pin(Code|Hash)?|hasPin|phone\w*|email|contentBase64|address\w*|houseReg\w*|birthDate|emergency\w*|photo\w*|lat|lng|device\w*|ip|ipAddress|userAgent|linkedUserId|lineUserId|filedBy\w*|url|\w+Url|href|notes?|\w*Note|body|reason|\w*Reason|\w*reasonCode|remarks?|comments?|line(Notify|User\w*|Id|Name|Link\w*|Contact\w*|Display\w*|Account\w*))$/i;
const NEVER = /^(nationalId|citizenId|sso(No|Number)|bankAccount\w*|pin(Code|Hash)?|hasPin|linkedUserId|lineUserId|lat|lng)$/i;

export const isBlockedKey = (k: string, exposes: readonly string[] = []): boolean => NEVER.test(k) || (BLOCKED.test(k) && !exposes.includes(k));
/** ชื่อใน `exposes` ที่ห้ามเปิดไม่ว่ากรณีใด */
export const neverExposable = (names: readonly string[]): string[] => names.filter((k) => NEVER.test(k));

const isPlain = (v: unknown): v is Record<string, unknown> => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const p: unknown = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};
/** ตัดช่องต้องห้ามทุกชั้น — ไม่มีอะไรให้ตัด = คืนตัวเดิม (คำตอบเดิมไม่เปลี่ยนแม้แต่ลำดับช่อง) */
export function stripBlocked<T>(v: T, exposes: readonly string[] = []): T {
  if (Array.isArray(v)) {
    const out = v.map((x) => stripBlocked(x, exposes));
    return (out.some((x, i) => x !== v[i]) ? out : v) as T;
  }
  if (!isPlain(v)) return v;
  let cut = false;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (isBlockedKey(k, exposes)) {
      cut = true;
      continue;
    }
    const y = stripBlocked(x, exposes);
    if (y !== x) cut = true;
    out[k] = y;
  }
  return (cut ? out : v) as T;
}

/** ตัดช่องตามชื่อทุกชั้น (ข้อความส่วนตัวในห้องที่มีคนอื่น) · `cut` = ชื่อที่มีเนื้อจริงและถูกตัด */
export function withoutKeys(v: unknown, names: readonly string[], cut: Set<string> = new Set()): unknown {
  if (Array.isArray(v)) return v.map((x) => withoutKeys(x, names, cut));
  if (!isPlain(v)) return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (!names.includes(k)) out[k] = withoutKeys(x, names, cut);
    else if (x !== null && x !== undefined && x !== "" && !(Array.isArray(x) && !x.length)) cut.add(k);
  }
  return out;
}

const MONEY_KEY = /(satang|baht|salary|wage|gross|payout|netpay|amount)/i;
/** ผลนี้มีช่องเงินไหม (กันลืมประกาศ `hr.money`) */
export function hasMoneyKey(v: unknown): boolean {
  if (Array.isArray(v)) return v.some(hasMoneyKey);
  return isPlain(v) && Object.entries(v).some(([k, x]) => (MONEY_KEY.test(k) && x !== null) || hasMoneyKey(x));
}
/** ข้อความบนการ์ดมีจำนวนเงินไหม (card.ts bahtTh) */
export const hasMoneyText = (s: string): boolean => /บาท|สตางค์|฿/.test(s);
