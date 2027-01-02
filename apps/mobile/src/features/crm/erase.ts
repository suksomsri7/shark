// ลบข้อมูลส่วนบุคคลของลูกค้าแบบรอ 7 วัน — 🔴 ที่เดียวที่รู้รูปคำสั่ง/คำตอบของเซิร์ฟเวอร์ (สัญญา: D-E3E4-notes.md รวมหัวข้อ R1–R4) + คำที่จอพูดตามสถานะ · ล้วน ไม่แตะ React
//   • วันมาจากเซิร์ฟเวอร์เท่านั้น (วันไทย YYYY-MM-DD) จอแค่จัดรูป · ปุ่มยกเลิกดู `canCancel` อย่างเดียว ห้ามซ่อนตามวันที่
//   • เซิร์ฟเวอร์รุ่นก่อนไม่ส่งช่องเหล่านี้ = ไม่มีคีย์ ⇒ จอเหมือนเดิมทุกอย่าง
import { dayOfIso, dayOfMs, isDay, type CalLang } from "@/src/lib/cal-date";
import type { Scope } from "./api";
import { dayText } from "./format";
import { codeOf, statusOf, type Patience } from "./net";
import { crmTranslate, type CrmKey } from "./strings";

/** รอ · กำลังลบ · ลบไม่สำเร็จ (เลยกำหนด = `overdue`) */
export type EraseState = "WAITING" | "ERASING" | "FAILED";
export type Erasure = {
  state: EraseState;
  /** null = เซิร์ฟเวอร์ส่งวันมาผิดรูป ⇒ ไม่พูดถึงวัน */
  cancelUntil: string | null;
  eraseOn: string | null;
  overdue: boolean;
  canCancel: boolean;
  /** null = คนเปิดไม่มีสิทธิ์ลบ เซิร์ฟเวอร์ไม่บอกเรื่องสมาชิก */
  /** ตอนนี้ผูกสมาชิกอยู่ไหม (ผูกหลังขอก็นับ) */
  memberLinked: boolean | null;
  /** คำขอนี้ลบสมาชิกด้วย และสมาชิกคนนั้นยังผูกอยู่ */
  memberWillErase: boolean | null;
  /** ส่วนของสมาชิกต้องผ่านการอนุมัติของร้านก่อน (ไม่มา = false) */
  memberNeedsApproval: boolean;
  /** รหัสผู้ขอ — ใช้เทียบว่าเป็นคำขอของเราเองเท่านั้น ไม่แสดง (null = ไม่มีสิทธิ์รู้) */
  askedBy: string | null;
};
/** ผลถ้าคนนี้กดขอตอนนี้ · null = ขอไม่ได้ (ไม่มีสิทธิ์ · มีคำขออยู่แล้ว · ลบแล้ว) */
export type ErasePreview = { cancelUntil: string; eraseOn: string; memberLinked: boolean; memberWillErase: boolean; memberNeedsApproval: boolean };
export type EraseFields = { /** ลบไปแล้ว (วันไทย · null = ไม่รู้วัน) */ erased?: { day: string | null }; erasure?: Erasure | null; erasePreview?: ErasePreview | null };
/** แถวของรายการ "รอลบ" · `id` = ลูกค้า */
export type EraseRow = Erasure & { id: string; name: string };

type Bag = Record<string, unknown>;
const bag = (x: unknown): Bag | null => (x && typeof x === "object" ? (x as Bag) : null);
const day = (x: unknown): string | null => (isDay(x) ? x : null);
const flag = (x: unknown): boolean | null => (typeof x === "boolean" ? x : null);

export function erasureOf(x: unknown): Erasure | null {
  const e = bag(x);
  if (!e) return null;
  return {
    state: e.state === "ERASING" || e.state === "FAILED" ? e.state : "WAITING",
    cancelUntil: day(e.cancelUntil),
    eraseOn: day(e.eraseOn),
    overdue: e.overdue === true,
    canCancel: e.canCancel === true,
    memberLinked: flag(e.memberLinked),
    memberWillErase: flag(e.memberWillErase),
    memberNeedsApproval: e.memberEraseNeedsApproval === true,
    askedBy: typeof e.requestedById === "string" ? e.requestedById : null,
  };
}
/** บอกวันไม่ได้ = ไม่ให้ขอ (แผ่นยืนยันต้องบอกวันลบและวันที่ยกเลิกได้ถึง) */
function previewOf(x: unknown): ErasePreview | null {
  const p = bag(x);
  const [cancelUntil, eraseOn] = [day(p?.cancelUntil), day(p?.eraseOn)];
  return p && cancelUntil && eraseOn ? { cancelUntil, eraseOn, memberLinked: p.memberLinked === true, memberWillErase: p.memberWillErase === true, memberNeedsApproval: p.memberEraseNeedsApproval === true } : null;
}
/** ช่องใหม่ของ contacts.get */
export function eraseFields(x: unknown): EraseFields {
  const d = bag(x) ?? {};
  return {
    ...(d.erased === true ? { erased: { day: typeof d.erasedAt === "string" ? dayOfIso(d.erasedAt) || null : null } } : {}),
    ...(d.erasure === undefined ? {} : { erasure: erasureOf(d.erasure) }),
    ...(d.erasePreview === undefined ? {} : { erasePreview: previewOf(d.erasePreview) }),
  };
}
const rowOf = (x: unknown): EraseRow[] => {
  const [r, e] = [bag(x), erasureOf(x)];
  return r && e && typeof r.contactId === "string" ? [{ ...e, id: r.contactId, name: typeof r.contactName === "string" ? r.contactName : "" }] : [];
};

/** ชนกับตัวลบพอดี เซิร์ฟเวอร์รอจนรู้ผล (ธุรกรรมยาวได้ 90 วินาที) ⇒ ห้ามตัดเวลาแบบคำสั่งอื่น */
export const ERASE_MS = 100_000;
/** iPhone ตัดคำขอเองที่ราว 60 วินาที ⇒ ส่งซ้ำแล้วเจอ "ยังทำอยู่" ต้องรอต่ออีกราวหนึ่งนาที จนพ้นเวลาที่เซิร์ฟเวอร์ใช้ได้นานสุด ก่อนบอกว่ายังไม่รู้ผล */
export const ERASE_PATIENCE: Patience = { polls: 15, every: 4000 };
/** ข้อความอังกฤษของเซิร์ฟเวอร์เป็นคำกลาง ("a value cannot be accepted") ไม่บอกว่าต้องทำอะไร ⇒ ใช้คำของจอแทน (ไทยใช้ของเซิร์ฟเวอร์) */
const plainEn = (k422: CrmKey | null) => (e: unknown): never => {
  const k = statusOf(e) === 422 ? k422 : codeOf(e) === "state_conflict" ? "eraseMoved" : null;
  if (k) Object.assign(e as object, { messageEn: crmTranslate("en", k) });
  throw e;
};
type Call = <T>(s: Scope, method: "GET" | "POST", path: string, o?: { query?: Record<string, string | undefined>; body?: unknown; key?: string; signal?: AbortSignal; ms?: number }) => Promise<T>;
/** สามคำสั่งของเซิร์ฟเวอร์ (ผสมเข้า crmApi) */
export const eraseOps = (call: Call) => ({
  /** op contacts.privacy.eraseRequest · `already` = มีคำขอค้างอยู่ก่อน ได้คำขอเดิม (ไม่นับใหม่ ไม่ยกระดับ) */
  eraseRequest: async (s: Scope, contactId: string, reason: string, key: string): Promise<{ erasure: Erasure | null; already: boolean }> => {
    const r = await call<unknown>(s, "POST", `/contacts/${encodeURIComponent(contactId)}/privacy/erase-request`, { key, ms: ERASE_MS, body: { confirm: true, reason } }).catch(plainEn("eraseCannot"));
    return { erasure: erasureOf(r), already: bag(r)?.already === true };
  },
  /** op contacts.privacy.eraseCancel · คำตอบต้องยืนยันว่ายกเลิกแล้ว ไม่งั้น = ไม่รู้ผล (ไปถามของจริง) */
  eraseCancel: async (s: Scope, contactId: string, reason: string, key: string): Promise<void> => {
    const r = await call<unknown>(s, "POST", `/contacts/${encodeURIComponent(contactId)}/privacy/erase-cancel`, { key, ms: ERASE_MS, body: { reason } }).catch(plainEn(null));
    if (bag(r)?.cancelled !== true) throw new Error("not_confirmed");
  },
  /** op contacts.privacy.eraseList — ไม่มีสิทธิ์ลบ = 403 · เซิร์ฟเวอร์รุ่นก่อน = 404 */
  eraseList: async (s: Scope, cursor?: string, signal?: AbortSignal): Promise<{ items: EraseRow[]; next: string | null }> => {
    const r = bag(await call<unknown>(s, "GET", "/contacts/privacy/erase-requests", { query: { take: "50", cursor }, signal }));
    return { items: (Array.isArray(r?.items) ? r.items : []).flatMap(rowOf), next: typeof r?.nextCursor === "string" ? r.nextCursor : null };
  },
});

// ───────── กติกาของจอ ─────────
export const REASON_MIN = 5;
export const REASON_MAX = 500;
/** ตรวจแบบเดียวกับเซิร์ฟเวอร์ (ตัดช่องว่างหัวท้ายก่อนนับ) */
export const reasonOk = (x: string): boolean => x.trim().length >= REASON_MIN && x.trim().length <= REASON_MAX;
/** ปุ่ม "ขอลบข้อมูล" กดได้ไหม */
export const askReady = (x: { reason: string; agreed: boolean; known: boolean; busy: boolean }): boolean => reasonOk(x.reason) && x.agreed && x.known && !x.busy;
/** กล่องเรื่องสมาชิกในแผ่นขอลบ · null = ลูกค้าไม่ใช่สมาชิก */
export const memberNote = (p: Omit<ErasePreview, "cancelUntil" | "eraseOn">): CrmKey | null => (!p.memberLinked ? null : !p.memberWillErase ? "eraseMemberNot" : p.memberNeedsApproval ? "eraseMemberAsk" : "eraseMemberToo");
/** ลบสมาชิกด้วย = ลูกค้าที่ผูกสมาชิกคนเดียวกันในระบบอื่นถูกลบตาม ต้องบอกทั้งก่อนขอและระหว่างรอ */
export const reaches = (p: Pick<Erasure, "memberLinked" | "memberWillErase">): boolean => p.memberLinked === true && p.memberWillErase === true;
/** แผ่นนี้ส่งไปแล้วไม่ได้คำตอบ (`lost`) แล้วพบคำขอที่รออยู่ของเราเอง = ครั้งนั้นสำเร็จ · นอกนั้นใช้คำกลาง ไม่อ้างว่าใครขอหรือขอเมื่อไร · `who` = คน:ร้าน */
export const foundText = (e: Erasure | null | undefined, who: string, lost: boolean): CrmKey => (lost && e?.state === "WAITING" && !!e.askedBy && who.startsWith(`${e.askedBy}:`) ? "eraseAsked" : "eraseAlready");
/** คำขอเดิมไม่ลบสมาชิก แต่คนนี้เคยเห็นว่าถ้าขอเองจะลบด้วย ⇒ ต้องบอกทางแก้ (ยกเลิกแล้วขอใหม่) */
export const askAgain = (e: Erasure | null | undefined, couldMember: boolean): boolean => !!e && couldMember && e.canCancel && e.memberLinked === true && e.memberWillErase === false;

export type EraseBanner = { title: string; sub: string; member: string | null; /** ผลถึงระบบอื่นของร้าน */ reach: string | null; cancel: boolean };
/** แถบแดงบนจอลูกค้า · `today` ใช้เลือกคำเท่านั้น (พ้นวันที่ยกเลิกได้ถึงแล้ว ห้ามเขียนว่า "ยกเลิกได้ถึง …") */
export function bannerOf(e: Erasure, now: number, lang: CalLang, again = false): EraseBanner {
  const t = (k: CrmKey, d?: string | null) => crmTranslate(lang, k, d ? { day: dayText(d, now, lang) } : undefined);
  const me = e.canCancel;
  const still = t(me ? "eraseStill" : "eraseStillBoss");
  // ห้ามบอกว่าเพราะไม่มีสิทธิ์ (อาจผูกสมาชิกหลังขอ) · ลบด้วย = สมาชิกที่ผูกอยู่ ไม่รวมคนที่ผูกเพิ่มหลังขอ (R4) เซิร์ฟเวอร์ไม่บอกว่ามีคนผูกเพิ่มไหม จึงพูดแบบนี้เสมอ
  const member = !e.memberLinked ? null : e.memberWillErase === false ? t(again ? "eraseAgain" : "eraseMemberKept") : e.state === "FAILED" || !e.memberWillErase ? null : t(e.memberNeedsApproval ? "eraseBarMemberAsk" : "eraseBarMember"); // ล้มแล้ว = ไม่สัญญาว่าจะลบสมาชิก
  const say = (title: string, sub: string): EraseBanner => ({ title, sub, cancel: me, member, reach: e.state !== "FAILED" && reaches(e) ? t("eraseBarReach") : null });
  // ล้มแล้วระบบไม่ลองเองอีก ⇒ ห้ามพูดถึงวันลบ · ทางต่อเดียวคือยกเลิกแล้วขอใหม่
  if (e.state === "FAILED") return say(t("eraseFailed"), t(me ? "eraseFailedSub" : "eraseFailedBoss"));
  if (e.state === "ERASING") return say(t("eraseNow"), t(me ? "eraseNowSub" : "eraseNowBoss"));
  if (e.overdue) return say(t("eraseOverdue"), still);
  if (!e.eraseOn || !e.cancelUntil) return say(t("eraseAwaits"), still);
  if (dayOfMs(now) > e.cancelUntil) return say(t("eraseDue", e.eraseOn), t(me ? "eraseDueSub" : "eraseDueBoss"));
  return say(t("eraseOn", e.eraseOn), t(me ? "eraseUntil" : "eraseUntilBoss", e.cancelUntil));
}
/** แถวในหน้ารายการ "รอลบ" */
export function waitRowText(e: Erasure, now: number, lang: CalLang): { sub: string; chip: string; alarm: boolean } {
  const t = (k: CrmKey, d?: string | null) => crmTranslate(lang, k, d ? { day: dayText(d, now, lang) } : undefined);
  if (e.state === "FAILED") return { sub: t("eraseTold"), chip: t("eraseChipFailed"), alarm: true };
  if (e.state === "ERASING") return { sub: t("eraseNow"), chip: t("eraseChipNow"), alarm: false };
  if (e.overdue) return { sub: e.eraseOn ? t("eraseRowRetry", e.eraseOn) : t("eraseOverdue"), chip: t("eraseChipOverdue"), alarm: true };
  if (e.eraseOn && e.cancelUntil && dayOfMs(now) > e.cancelUntil) return { sub: t("eraseRowDue", e.eraseOn), chip: t("eraseChipWait"), alarm: false };
  return { sub: e.eraseOn ? t("eraseRowOn", e.eraseOn) : t("eraseAwaits"), chip: t("eraseChipWait"), alarm: false };
}
/** หัวข้อของลูกค้าที่ลบข้อมูลแล้ว */
export const erasedTitle = (x: { day: string | null }, now: number, lang: CalLang): string => (x.day ? crmTranslate(lang, "erasedOn", { day: dayText(x.day, now, lang) }) : crmTranslate(lang, "erasedChip"));
