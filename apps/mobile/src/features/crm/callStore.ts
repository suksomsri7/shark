// "กดโทรจากจอ CRM ใหม่ → ลงพื้นหลัง → กลับเข้าแอป → แผ่นบันทึกสายเด้งเอง" — ล้วน ไม่แตะ React/Linking
// 🔴 แนวเดียวกับ src/lib/call-prompt.ts ของจอเดิม แต่เก็บสายที่รอ "คนละที่" และไม่เรียก markPendingCall ของเดิมเลย
//    ⇒ useCallPrompt ใน crm/_layout.tsx เดิมไม่เห็นสายนี้ → แผ่นของจอเดิมไม่เด้งซ้อน (ไม่ต้องแก้ไฟล์เดิม)
// 🔴 ไม่เก็บลงดิสก์ · ไม่เก็บเบอร์ (เก็บแค่รหัสผู้ติดต่อ/ดีล)

export type CallTarget = { tenantId: string; systemId: string; contactId: string; dealId: string | null };
type Pending = CallTarget & { startedAt: number; backgrounded: boolean };
export type CallBack = CallTarget & { durationSec: number };

let pending: Pending | null = null;

/** กลับมา active โดยไม่เคยลงพื้นหลัง (กดยกเลิกหน้าต่าง "โทร?" ของระบบ) และจำไว้นานกว่านี้แล้ว = ไม่ได้โทรจริง ⇒ ลืม */
export const NO_CALL_FORGET_MS = 15_000;
/** กลับมาช้ากว่านี้ = ไม่เกี่ยวกับสายนั้นแล้ว */
export const MAX_AWAY_MS = 3 * 60 * 60 * 1000;

export function markCall(t: CallTarget, now = Date.now()): void {
  pending = { ...t, startedAt: now, backgrounded: false };
}
export function clearCall(): void {
  pending = null;
}
export const hasPending = (): boolean => pending !== null;

/** แอปเปลี่ยนสถานะ · คืนสายที่ต้องเปิดแผ่นบันทึก (แล้วล้างทิ้ง) หรือ null */
export function onAppState(state: string, now = Date.now()): CallBack | null {
  const p = pending;
  if (!p) return null;
  if (state === "background") {
    p.backgrounded = true;
    return null;
  }
  if (state !== "active") return null;
  const away = now - p.startedAt;
  if (!p.backgrounded) {
    if (away > NO_CALL_FORGET_MS) pending = null;
    return null;
  }
  pending = null;
  if (away > MAX_AWAY_MS) return null;
  const { startedAt: _s, backgrounded: _b, ...t } = p;
  return { ...t, durationSec: Math.max(0, Math.round(away / 1000)) };
}

/** เปิดหน้าโทรของเครื่อง · เปิดไม่ได้ = ลืมสายนั้น (ไม่เด้งแผ่นของสายที่ไม่ได้โทร) · `phone` = ตัวเลข/+ เท่านั้น */
export async function dialOut(open: (url: string) => Promise<unknown>, t: CallTarget, phone: string, now = Date.now()): Promise<boolean> {
  markCall(t, now);
  try {
    await open(`tel:${phone}`);
    return true;
  } catch {
    clearCall();
    return false;
  }
}

/** ระยะเวลาที่แสดงในแผ่น: "3 นาที 12 วินาที" */
export function durationParts(sec: number): { m: number; s: number } {
  const x = Math.max(0, Math.round(sec));
  return { m: Math.floor(x / 60), s: x % 60 };
}
