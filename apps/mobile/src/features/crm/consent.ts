// การรับข่าวสารและความยินยอม — 🔴 ที่เดียวที่กลับด้านระหว่าง "สวิตช์เปิด = ลูกค้ายอมรับ" กับ `optOut` ของเซิร์ฟเวอร์ — ล้วน ไม่แตะ React
//   หลักฐานตามกฎหมายข้อมูลส่วนบุคคล: ป้าย ค่าที่แสดง และค่าที่ส่ง ต้องพูดเรื่องเดียวกัน · แสดงค่าที่เซิร์ฟเวอร์ยืนยันแล้วเท่านั้น
//   ป้ายในแอปเป็นประโยคบวก (หน้าเว็บใช้ "ไม่รับข่าวสารการตลาด" + checked = optOut — ความหมายเดียวกัน คนละด้าน)
import type { ContactFetch, ConsentChannel, ContactFull } from "./wire";

export type SwitchKey = "marketing" | "tracking";
export type ConsentSwitch = {
  key: SwitchKey;
  label: "acceptMarketing" | "acceptTracking";
  /** ลูกค้ายอมรับอยู่ */
  on: boolean;
  /** สถานะปัจจุบันจากเซิร์ฟเวอร์ เป็นคำ */
  state: "marketingOn" | "marketingOff" | "trackingOn" | "trackingOff";
  /** แตะแล้วส่ง `optOut` เป็นค่านี้ */
  nextOptOut: boolean;
};
export function switchesOf(p: Pick<ContactFull, "optOut" | "trackingOptOut">): ConsentSwitch[] {
  const one = (key: SwitchKey, label: ConsentSwitch["label"], optOut: boolean): ConsentSwitch => ({ key, label, on: !optOut, state: `${key}${optOut ? "Off" : "On"}`, nextOptOut: !optOut });
  return [one("marketing", "acceptMarketing", p.optOut), one("tracking", "acceptTracking", p.trackingOptOut)];
}

/** ความยินยอมรายช่องทาง: เลือกได้สองอย่าง · "ยังไม่เคยถาม" แสดงอย่างเดียว */
export type ChannelState = "consentYes" | "consentNo" | "consentUnknown";
export const channelState = (granted: ConsentChannel["granted"]): ChannelState => (granted === null ? "consentUnknown" : granted ? "consentYes" : "consentNo");
export const CHANNEL_CHOICES = [
  { key: "yes", label: "consentYes", granted: true },
  { key: "no", label: "consentNo", granted: false },
] as const;

// ── คำตอบของเซิร์ฟเวอร์ → ข้อมูลบนจอ (คำตอบไม่มีค่ามา = ไม่เปลี่ยน รอโหลดของจริง) ──
const withContact = (d: ContactFetch, p: Partial<ContactFull>): ContactFetch => ({ ...d, contact: { ...d.contact, ...p } });
export const gotOptOut = (d: ContactFetch, r: { marketingOptOut?: boolean }): ContactFetch => (typeof r?.marketingOptOut === "boolean" ? withContact(d, { optOut: r.marketingOptOut }) : d);
export const gotTracking = (d: ContactFetch, r: { trackingOptOut?: boolean }): ContactFetch => (typeof r?.trackingOptOut === "boolean" ? withContact(d, { trackingOptOut: r.trackingOptOut }) : d);
export const gotConsent = (d: ContactFetch, r: { channel?: string; granted?: boolean }): ContactFetch =>
  typeof r?.granted === "boolean" ? withContact(d, { channels: d.contact.channels.map((x) => (x.channel === r.channel ? { ...x, granted: r.granted! } : x)) }) : d;
