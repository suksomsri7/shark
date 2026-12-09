// ─────────────────────────────────────────────────────────────
// agency/links-core.ts — ส่วนบริสุทธิ์ของลิงก์ขายเอเจนซี่ · RUN TRIPS A1.8a (ใบสั่ง ledger/trips-briefs/A1.8.md §3.1 · OQ150 · OE-2 OE-3 OE-4)
// รหัสสุ่ม 22 ตัว [A-Za-z0-9] (≈131 บิต · ไม่มีรหัสตั้งเอง) · วันหมดอายุจาก A38 · เพดานส่วนลดตอนสร้าง (A24 ณ ชั้น AGENT)
// 🔴 บริสุทธิ์: import ได้เฉพาะ node:crypto · กติกา "ใช้ได้" อยู่ที่ trips/agency-link-core.ts (agentLinkUsable · ตัวเดียวทั้งระบบ)
// ─────────────────────────────────────────────────────────────
import { randomBytes } from "node:crypto";

export const AGENT_LINK_CODE_LEN = 22;
export const AGENT_LINK_CODE_RE = /^[A-Za-z0-9]{22}$/;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/** 62 × 4 = 248 — ไบต์ ≥ 248 ทิ้ง (ไม่เอนเอียง) */
const LIMIT = 248;

/** รหัสลิงก์ใหม่ (randomBytes · ไม่เอนเอียง) — 22 ตัว [A-Za-z0-9] ≈ 131 บิต (CC §M ≥ 128) */
export function newLinkCode(): string {
  let out = "";
  while (out.length < AGENT_LINK_CODE_LEN) {
    for (const b of randomBytes(32)) {
      if (b >= LIMIT) continue;
      out += ALPHABET[b % 62];
      if (out.length === AGENT_LINK_CODE_LEN) break;
    }
  }
  return out;
}

/** A38 «agency.link.defaultExpiryDays» ⇒ expiresAt (0 = ไม่หมดอายุ · ค่าที่อ่านไม่ได้ ⇒ 365 วัน) */
export function linkExpiresAt(now: Date, days: unknown): Date | null {
  const n = typeof days === "number" && Number.isInteger(days) && days >= 0 && days <= 3650 ? days : 365;
  return n === 0 ? null : new Date(now.getTime() + n * 86_400_000);
}

/** เพดานส่วนลดตอนสร้าง (OE-4): A24 เปิด ⇒ discountBp ≤ capPct × 100 · ปิด ⇒ ต้อง 0/ไม่มี */
export function linkDiscountWithinCap(discountBp: number | null | undefined, cap: unknown): boolean {
  const bp = discountBp ?? 0;
  if (bp === 0) return true;
  const c = typeof cap === "object" && cap !== null ? (cap as { enabled?: unknown; capPct?: unknown }) : {};
  if (c.enabled !== true || typeof c.capPct !== "number") return false;
  return bp <= c.capPct * 100;
}
