// คำสั่งเขียนหนึ่งตัวของจอรายตัว (ลูกค้า · บริษัท) — ล้วน ไม่แตะ React · ใช้ทั้งในจอ (useEntity) และข้อสอบ
import { forgetKeys, isDenied, keyed, whyOf, type Why } from "./api";
import { learnEditRight } from "./callInvite";
import { editDoubtOf } from "./editForm";
import type { After, EntityStore } from "./entityStore";
import { sendKeyed, type Patience } from "./net";

/** ใบที่คำสั่งนี้เป็นของมัน — จับไว้ตอนกด (แผงเปลี่ยนไปเป็นลูกค้าคนอื่นระหว่างส่ง ต้องไม่ปนกัน) */
export type Target = { who: string; kind: string; id: string };
export const slotOf = (at: Target, name: string): string => `${at.who}/${at.kind}/${at.id}/${name}`;
/** ชื่อคำสั่งที่ค่าซ้ำได้ ไม่ใช่การ "ตั้งค่า" (โน้ตสองใบคั่นกันได้ รหัสเดิมต้องอยู่) */
const ADDS = new Set(["note"]);
/** เก็บเข้าคลัง ↔ กู้คืน · ขอลบ ↔ ยกเลิก เป็นช่องเดียวกัน (ขอ → ยกเลิก → ขอใหม่ด้วยเหตุผลเดิม ต้องเป็นคำขอใหม่) */
const slotName = (name: string) => (name === "restore" ? "archive" : name === "erase-cancel" ? "erase" : name);

/** คำสั่ง "ตั้งค่า" ของลูกค้า/บริษัท (ความยินยอมดูแลเองใน consentSheet.ts learnConsent) */
const SETS = ["edit", "lead", "tags", "owner", "archive", "erase", "forecast", "pipeline", "reopen", "delete", "lines"];
/** ได้ค่าจริงของใบนี้จากเซิร์ฟเวอร์แล้ว ⇒ กดครั้งต่อไปเป็นคำสั่งใหม่ — คนอื่นอาจเปลี่ยนไปหลังคำขอเก่าที่ไม่รู้ผล รหัสเดิมจะได้คำตอบเก่าโดยไม่บันทึก */
export function learnEntity(at: Target, keep?: string): void {
  for (const name of SETS) if (name !== keep) forgetKeys(slotOf(at, name));
  editDoubtOf(slotOf(at, "edit")).known();
}

/** ผู้ดูแลของดีลก่อนสั่งโอนครั้งล่าสุด — ใช้เมื่อ deals.get ไม่บอกคำขอโอน (เซิร์ฟเวอร์รุ่นก่อน) · บอก (`approvals`) = ไม่ส่ง ownerId ให้ learnDeal: เซิร์ฟเวอร์คืนใบเดิมที่ยังรอให้เอง และใบที่ไม่ผ่านแล้วต้องขอใหม่ได้ทันที */
const ownerBefore = new Map<string, string | null>();
/** กำลังจะโอน — 🔴 ผู้ดูแลยังคนเดิม ≠ ไม่มีอะไรเกิดขึ้น (อาจยื่นขออนุมัติไปแล้ว ซึ่ง deals.get ไม่บอก) ⇒ คงรหัสเดิมจนเห็นผู้ดูแลเปลี่ยน กดซ้ำ = คำขอใบเดิม */
export const askOwner = (at: Target, now: string | null): void => void ownerBefore.set(slotOf(at, "owner"), now);

/** ได้ดีลจากเซิร์ฟเวอร์แล้ว · 🔴 ออกเอกสารต่างจากคำสั่งตั้งค่า: ยังไม่เห็นใบ ≠ ไม่ได้ออก (คำขอเดิมอาจยังไปไม่ถึง) ⇒ คงรหัสเดิมไว้จนเห็นใบจริง */
export function learnDeal(at: Target, docTypes: readonly string[], ownerId?: string | null): void {
  const slot = slotOf(at, "owner");
  const same = ownerId !== undefined && ownerBefore.has(slot) && ownerBefore.get(slot) === ownerId;
  if (!same) ownerBefore.delete(slot);
  learnEntity(at, same ? "owner" : undefined);
  if (docTypes.includes("QUOTATION")) forgetKeys(slotOf(at, "quote"));
  if (docTypes.includes("INVOICE")) forgetKeys(slotOf(at, "invoice"));
}

/** คำสั่งที่ใช้สิทธิ์ "แก้ไขผู้ติดต่อ" ข้อเดียวล้วน (เก็บเข้าคลัง/โน้ตใช้คีย์อื่น) */
const EDITS = new Set(["edit", "lead", "tags", "owner"]);

/** คืนเหตุผลที่ล้ม (null = สำเร็จ) · รหัสกันซ้ำคงเดิมเมื่อยังไม่รู้ผล */
export async function runAct<T, R>(store: Pick<EntityStore<T>, "write">, at: Target, name: string, body: unknown, go: (key: string) => Promise<R>, after: After<T, R> & { /** คำสั่งที่เซิร์ฟเวอร์ใช้เวลานาน */ patience?: Patience }, sleep: (ms: number) => Promise<void>): Promise<Why | null> {
  try {
    await keyed({ ...at, name, body }, (key) => store.write(() => sendKeyed(() => go(key), sleep, after.patience), after), ADDS.has(name) ? null : slotOf(at, slotName(name)));
    if (at.kind === "people" && EDITS.has(name)) learnEditRight(at.who, true);
    return null;
  } catch (e) {
    if (at.kind === "people" && EDITS.has(name) && isDenied(e)) learnEditRight(at.who, false);
    return whyOf(e);
  }
}
