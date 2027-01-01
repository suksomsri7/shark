// "กดโทรจากจอ CRM ใหม่ → ลงพื้นหลัง → กลับเข้าแอป → แผ่นบันทึกสายเด้งเอง" — ล้วน ไม่แตะ React/Linking
// 🔴 แนวเดียวกับ src/lib/call-prompt.ts ของจอเดิม แต่เก็บสายที่รอ "คนละที่" และไม่เรียก markPendingCall ของเดิมเลย
//    ⇒ useCallPrompt ใน crm/_layout.tsx เดิมไม่เห็นสายนี้ → แผ่นของจอเดิมไม่เด้งซ้อน (ไม่ต้องแก้ไฟล์เดิม)
// 🔴 ไม่เก็บลงดิสก์ · ไม่เก็บเบอร์ (เก็บแค่รหัสผู้ติดต่อ/ดีล)
import type { PhoneRead } from "./wire";

export type CallTarget = { tenantId: string; systemId: string; contactId: string; dealId: string | null };
type Pending = CallTarget & { askedAt: number; /** กลับมาอยู่หน้าแอปโดยยังไม่เคยลงพื้นหลัง (หน้าต่าง "โทร?" ของ iOS ปิดไป) */ activeAt: number | null; /** ลงพื้นหลังจริงเมื่อไร */ leftAt: number | null; /** หน้าต่างของระบบเคยขึ้นทับแอปหลังกดโทร (iOS แจ้ง "inactive") */ prompted: boolean };
export type CallBack = CallTarget & { durationSec: number; /** เวลาเริ่มสาย (โดยประมาณ) */ startedAt: number };

let pending: Pending | null = null;

/** หลังกดโทร ต้องลงพื้นหลังภายในเท่านี้ ไม่งั้นการออกจากแอปครั้งนั้นไม่เกี่ยวกับสาย (กดยกเลิกแล้วใช้แอปต่อ) */
export const NO_CALL_FORGET_MS = 15_000;
/** หน้าต่าง "โทร?" ปิดแล้วยังไม่ลงพื้นหลังในเท่านี้ = กดยกเลิก */
export const CANCEL_MS = 3000;
/** หายไปสั้นกว่านี้ = ไม่ได้คุย */
export const MIN_AWAY_MS = 3000;
/** กลับมาช้ากว่านี้ = ไม่เกี่ยวกับสายนั้นแล้ว */
export const MAX_AWAY_MS = 3 * 60 * 60 * 1000;

export function markCall(t: CallTarget, now = Date.now()): void {
  pending = { ...t, askedAt: now, activeAt: null, leftAt: null, prompted: false };
}
/** ลืมสายที่จำไว้ (เปิดหน้าโทรไม่ได้ · ออกจากระบบ · สลับร้าน · ออกจากโซน CRM) */
export function clearCall(): void {
  pending = null;
}
export const hasPending = (): boolean => pending !== null;

/** แอปเปลี่ยนสถานะ · คืนสายที่ต้องเปิดแผ่นบันทึก (แล้วล้างทิ้ง) หรือ null · ระยะเวลา = ช่วงที่อยู่เบื้องหลังจริง */
export function onAppState(state: string, now = Date.now()): CallBack | null {
  const p = pending;
  if (!p) return null;
  if (state === "background") {
    if (p.leftAt !== null) return null;
    const calling = now - p.askedAt <= NO_CALL_FORGET_MS && (p.activeAt === null || now - p.activeAt <= CANCEL_MS);
    if (calling) p.leftAt = now;
    else pending = null;
    return null;
  }
  if (state === "inactive" && now - p.askedAt <= NO_CALL_FORGET_MS) p.prompted = true;
  if (state !== "active") return null;
  if (p.leftAt === null) {
    p.activeAt = now;
    if (now - p.askedAt > NO_CALL_FORGET_MS) pending = null;
    return null;
  }
  pending = null;
  const away = now - p.leftAt;
  if (away < MIN_AWAY_MS || away > MAX_AWAY_MS) return null;
  return { tenantId: p.tenantId, systemId: p.systemId, contactId: p.contactId, dealId: p.dealId, durationSec: Math.round(away / 1000), startedAt: p.leftAt };
}

/** เปิดหน้าโทรของเครื่อง · เปิดไม่ได้ = ลืมสายนั้น (ไม่เด้งแผ่นของสายที่ไม่ได้โทร) · `phone` = ตัวเลข/+ เท่านั้น
 *  iOS โยนข้อผิดพลาดตัวเดียวกันทั้ง "ผู้ใช้กดยกเลิก" และ "เปิดไม่ได้" (RCTLinkingManager: success = NO) ⇒ แยกจากสถานะแอป:
 *  หน้าต่างของระบบขึ้นแล้ว = เครื่องโทรได้ ผู้ใช้ยกเลิกเอง (เงียบ) · ไม่มีหน้าต่างเลย = เปิดไม่ได้จริง */
export async function dialOut(open: (url: string) => Promise<unknown>, t: CallTarget, phone: string, now = Date.now()): Promise<"dialed" | "cancelled" | "cannotOpen"> {
  markCall(t, now);
  const mine = pending;
  try {
    await open(`tel:${phone}`);
    return "dialed";
  } catch {
    if (!mine || pending !== mine) return "cancelled"; // กลับเข้าแอปและจบสายไปก่อนแล้ว
    if (mine.leftAt !== null) return "dialed"; // ลงพื้นหลังไปแล้วจริง: ให้แผ่นบันทึกสายตัดสินจากเวลาที่หายไป
    clearCall();
    return mine.prompted ? "cancelled" : "cannotOpen";
  }
}

export type Dialed = "dialed" | "none" | "hidden" | "unreadable" | "cannotOpen" | "cancelled" | "left";
/** กดโทร: ขอเบอร์ตอนนี้ (หนึ่งคำขอต่อการกด) แล้วเปิดหน้าโทร — 🔴 เบอร์อยู่แค่ในตัวแปรของการกดครั้งนี้ ไม่เก็บ ไม่ log
 *  `known` = เบอร์ที่จอนั้นแสดงอยู่แล้ว · `still` = ผู้ใช้ยังอยู่ที่จอที่กด (ออกไปแล้วไม่เปิดหน้าโทรทับ) */
export async function callContact(d: { read(): Promise<PhoneRead>; open(url: string): Promise<unknown>; still(): boolean }, t: CallTarget, known: string | null = null): Promise<Dialed> {
  const r: PhoneRead = known ? { tel: known } : await d.read();
  if (!d.still()) return "left";
  if (!("tel" in r)) return r.why;
  return dialOut(d.open, t, r.tel);
}

/** ทำได้ครั้งเดียวจนเรียก `back` (จอกลับมาอยู่ข้างหน้า) */
export function onceTillBack(): { go: (f: () => void) => void; back: () => void } {
  let gone = false;
  return {
    go: (f) => {
      if (gone) return;
      gone = true;
      f();
    },
    back: () => {
      gone = false;
    },
  };
}
/** กดซ้ำระหว่างที่ครั้งก่อนยังไม่จบ = ไม่ทำอะไร (null) */
export function oneAtATime<A extends unknown[], R>(fn: (...a: A) => Promise<R>): (...a: A) => Promise<R | null> {
  let busy = false;
  return async (...a) => {
    if (busy) return null;
    busy = true;
    try {
      return await fn(...a);
    } finally {
      busy = false;
    }
  };
}

/** เปิดแผ่นเองเพื่อถ่ายภาพ (`?demoCall=1` เฉพาะ __DEV__) — CallHost เป็นผู้ฟัง */
let host: ((c: CallBack) => void) | null = null;
export function onAskCall(fn: (c: CallBack) => void): () => void {
  host = fn;
  return () => {
    if (host === fn) host = null;
  };
}
export const askCall = (c: CallBack): void => host?.(c);

// ── สายที่บันทึกไม่สำเร็จหลังแผ่นปิดไปแล้ว ── เปิดแผ่นคืนพร้อมสิ่งที่กรอก · ไม่มีใครรับ (ออกจากโซน CRM · มีแผ่นอื่นเปิดอยู่) = เก็บไว้จนกลับเข้าโซน
//   🔴 หน่วยความจำเท่านั้น · ไม่มีเบอร์ · คีย์ = คน+ร้าน
type Host = { owner: string; /** คืน false = รับตอนนี้ไม่ได้ */ offer(d: unknown): boolean };
let sheetHost: Host | null = null;
type Kept = { draft: unknown; /** เก็บครั้งแรกเมื่อไร (เปิดคืนแล้วกลับไปรอ = นับต่อ) */ since: number };
const callDrafts = new Map<string, Kept[]>();
const firstKept = new WeakMap<object, number>();
/** ค้างนานกว่านี้ = ทิ้ง (วันรุ่งขึ้นเข้า CRM แผ่นของเมื่อวานต้องไม่เด้ง) */
export const CALL_DRAFT_MS = 3 * 60 * 60 * 1000;
export function returnCall(owner: string, draft: object, now = Date.now()): "shown" | "kept" {
  if (sheetHost?.owner === owner && sheetHost.offer(draft)) return "shown";
  const since = firstKept.get(draft) ?? now;
  firstKept.set(draft, since);
  callDrafts.set(owner, [...(callDrafts.get(owner) ?? []), { draft, since }]);
  return "kept";
}
/** ใบเก่าสุดที่รอเปิดคืน (หยิบแล้วเอาออก) */
export function takeCallDraft<D>(owner: string, now = Date.now()): D | null {
  const [first, ...rest] = (callDrafts.get(owner) ?? []).filter((x) => now - x.since < CALL_DRAFT_MS);
  if (rest.length) callDrafts.set(owner, rest);
  else callDrafts.delete(owner);
  return (first?.draft as D | undefined) ?? null;
}
export function hostCalls(h: Host): () => void {
  sheetHost = h;
  return () => {
    if (sheetHost === h) sheetHost = null;
  };
}
let lastLogin: string | null = null;
/** เข้าโซน: เหลือเฉพาะของคน+ร้านนี้ (`owner`) ในการเข้าสู่ระบบครั้งนี้ — สลับร้าน/คนอื่นใช้เครื่อง/ออกจากระบบแล้วเข้าใหม่ = ทิ้ง
 *  `login` = ตัวแทนของการเข้าสู่ระบบ (loginTag) ไม่ใช่กุญแจเอง */
export function keepCallDraftsOf(owner: string, login: string | null): void {
  if (/^:|:$/.test(owner)) return; // ยังไม่รู้ว่าเป็นใคร/ร้านไหน (แอปกำลังประกอบจอ) = ยังตัดสินไม่ได้ · รู้เมื่อไรค่อยทิ้งของคนอื่น
  if (login !== lastLogin) callDrafts.clear();
  lastLogin = login;
  for (const k of [...callDrafts.keys()]) if (k !== owner) callDrafts.delete(k);
}
/** ย่อกุญแจเข้าระบบเป็นเลขไว้เทียบว่า "ครั้งเดิมไหม" (ย้อนกลับเป็นกุญแจไม่ได้ · ไม่เก็บกุญแจไว้อีกที่) */
export function loginTag(token: string | null): string | null {
  if (!token) return null;
  let h = 5381;
  for (let i = 0; i < token.length; i++) h = ((h * 33) ^ token.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** ระยะเวลาที่แสดงในแผ่น: "3 นาที 12 วินาที" */
export function durationParts(sec: number): { m: number; s: number } {
  const x = Math.max(0, Math.round(sec));
  return { m: Math.floor(x / 60), s: x % 60 };
}
