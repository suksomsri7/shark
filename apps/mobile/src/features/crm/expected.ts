// กันเขียนทับด้วย `expected` (C2b · กติกา R3-2 ใน C2b-notes) — ล้วน ไม่แตะ React
//   ส่งได้เฉพาะเซิร์ฟเวอร์ที่รู้จัก (คำตอบอ่านมีช่องใหม่) — รุ่นก่อนปฏิเสธช่องที่ไม่รู้จัก (422)
//   409 `state_conflict` = ไม่มีอะไรถูกเขียน ⇒ อ่านค่าปัจจุบันก่อนเสมอ:
//     เท่ากับที่ตั้งใจ = สำเร็จ (ครั้งก่อนลงแล้วแต่คำตอบหาย) · ไม่เท่า = มีคนเปลี่ยนไปก่อน บอก + แสดงค่าจริง ไม่ส่งทับเอง
import { crmTranslate } from "./strings";
import { getLang } from "@/src/i18n";
import { crmApi, type Scope, type Why } from "./api";
import type { After } from "./entityStore";
import type { ConsentChannel, ContactFetch, ContactFull, LeadStatus } from "./wire";

export async function settleClash<T>(why: Why | null, o: { /** ค่าปัจจุบัน · โยน/undefined = อ่านไม่ได้ */ read(): Promise<T | undefined>; same(now: T): boolean; /** ข้อความเมื่อมีคนเปลี่ยนไปก่อน */ changed(now: T): string }): Promise<Why | null> {
  if (!why?.clash) return why;
  const now = await o.read().catch(() => undefined);
  // อ่านไม่ได้: ไม่รู้ว่าค่าที่ชนเป็นของเราเองหรือของคนอื่น
  if (now === undefined) return { text: crmTranslate(getLang(), "clashNoRead"), unsure: true };
  return o.same(now) ? null : { text: o.changed(now), unsure: false, clash: true };
}

/** เซิร์ฟเวอร์รับ `expected` ของลูกค้าไหม (contacts.get ส่งธงสิทธิ์มาพร้อมกันในรุ่นเดียวกัน) */
export const guarded = (c: Pick<ContactFull, "can"> | null | undefined): boolean => !!c?.can;
/** สถานะที่เห็นบนจอตอนกด · undefined = ไม่ส่ง */
export const leadExpected = (c: Pick<ContactFull, "can" | "lead"> | null | undefined): LeadStatus | undefined => (c && guarded(c) ? c.lead : undefined);
export type ConsentWas = { granted: boolean | null; at: string | null };
/** 🔴 ส่ง `at` เสมอตามที่ได้มา แม้เป็น null (ไม่ส่ง = คำขอเก่าที่ค่าบังเอิญตรงผ่านได้) */
export function consentExpected(c: Pick<ContactFull, "can" | "channels"> | null | undefined, channel: ConsentChannel["channel"]): ConsentWas | undefined {
  const x = c && guarded(c) ? c.channels.find((y) => y.channel === channel) : undefined;
  return x && { granted: x.granted, at: x.at ?? null };
}

type Act = (name: string, body: unknown, go: (s: Scope, key: string) => Promise<unknown>, after: After<ContactFetch, unknown> & { people?: boolean }) => Promise<Why | null>;
/** ตั้งสถานะลูกค้า (op contacts.setLeadStatus) · `seen` = ลูกค้าบนจอตอนกด · `moved` = ชนแล้ว จออื่นอาจยังแสดงค่าเก่า */
export const leadSender = (act: Act, contactId: string, moved: () => void) => async (v: LeadStatus, seen: ContactFull | null | undefined): Promise<Why | null> => {
  const expected = leadExpected(seen);
  let sc: Scope | null = null;
  const why = await act("lead", expected ? { v, expected } : v, (s, k) => ((sc = s), crmApi.setLead(s, contactId, v, k, expected)), { load: "none", patch: (d) => ({ ...d, contact: { ...d.contact, lead: v } }), people: true });
  if (why?.clash) moved();
  const say = (k: Parameters<typeof crmTranslate>[1], x?: Record<string, string>) => crmTranslate(getLang(), k, x);
  return settleClash(why, { read: async () => (sc ? (await crmApi.contact(sc, contactId, null)).contact : undefined), same: (p) => p.lead === v, changed: (p) => say("leadChanged", { now: say(`lead_${p.lead}`) }) });
};
