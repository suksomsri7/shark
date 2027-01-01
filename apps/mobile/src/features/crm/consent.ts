// การรับข่าวสารและความยินยอม — 🔴 ที่เดียวที่กลับด้านระหว่าง "ลูกค้ายอมรับ (yes)" กับ `optOut` ของเซิร์ฟเวอร์ — ล้วน ไม่แตะ React
//   หลักฐานตามกฎหมายข้อมูลส่วนบุคคล: ป้าย ค่าที่แสดง และค่าที่ส่ง ต้องพูดเรื่องเดียวกัน · แสดงค่าที่เซิร์ฟเวอร์ยืนยันแล้วเท่านั้น
//   🔴 ทุกปุ่มมีค่าตายตัว (รับ / ไม่รับ) — ห้ามมีปุ่มที่ "สลับค่า": ค่าบนจออาจเปลี่ยนเองจากการโหลดก่อนนิ้วแตะ
//   ป้ายในแอปเป็นประโยคบวก (หน้าเว็บใช้ "ไม่รับข่าวสารการตลาด" + checked = optOut — ความหมายเดียวกัน คนละด้าน)
import { crmApi, type Scope } from "./api";
import { consentExpected, type ConsentWas } from "./expected";
import type { ConsentChannel, ContactFetch, ContactFull } from "./wire";

/** marketing = รับข่าวสาร · tracking = ให้ติดตาม · ch:<ช่องทาง> = ความยินยอมรายช่องทาง */
export type ConsentRow = "marketing" | "tracking" | `ch:${string}`;
type Values = Pick<ContactFull, "optOut" | "trackingOptOut" | "channels" | "marketing">;
/** ค่าที่เซิร์ฟเวอร์มีอยู่: ลูกค้ายอมรับไหม · null = ยังไม่เคยถาม ⇒ ไม่มีปุ่มไหนถูกเลือกไว้ กดได้ทั้งคู่ (ข่าวสาร: รู้เมื่อเซิร์ฟเวอร์ส่ง `marketing`) */
export function valueOf(p: Values, row: ConsentRow): boolean | null {
  if (row === "marketing") return p.optOut ? false : p.marketing === null ? null : true;
  if (row === "tracking") return !p.trackingOptOut;
  return p.channels.find((x) => `ch:${x.channel}` === row)?.granted ?? null;
}

export type MainState = "marketingNeverOn" | "marketingNeverOff" | "marketingOn" | "marketingNoChannel" | "marketingOff" | "trackingOn" | "trackingOff";
export type MainRow = { row: "marketing" | "tracking"; label: "acceptMarketing" | "acceptTracking"; value: boolean | null; state: MainState };
/** สองแถวบนของแผ่น
 *  `marketing: null` = ยังไม่เคยถาม บอกตรง ๆ · `marketing` ไม่มา (เซิร์ฟเวอร์รุ่นก่อน):
 *  🔴 คำตอบของเซิร์ฟเวอร์แยกไม่ได้ว่า optOut=false คือ "ลูกค้ายืนยันว่ารับ" หรือ "ยังไม่เคยแจ้ง" ⇒ คำบอกสถานะต้องไม่อ้างว่าลูกค้าตอบรับแล้ว
 *     และไม่มีช่องทางใดยินยอม = ระบบยังไม่ส่ง (consents.ts canContact ข้อ 4) */
export function mainRows(p: Values): MainRow[] {
  const yes = valueOf(p, "marketing");
  const some = p.channels.some((x) => x.granted);
  const track = valueOf(p, "tracking")!;
  return [
    { row: "marketing", label: "acceptMarketing", value: yes, state: yes === false ? "marketingOff" : yes === null ? (some ? "marketingNeverOn" : "marketingNeverOff") : some ? "marketingOn" : "marketingNoChannel" },
    { row: "tracking", label: "acceptTracking", value: track, state: track ? "trackingOn" : "trackingOff" },
  ];
}

/** ที่มาของแถวข่าวสาร → คำบนจอ (ข้อความอยู่ที่ strings4.ts by_* ที่เดียว)
 *  🔴 หลักฐานตามกฎหมาย: ห้ามเขียนว่า "ลูกค้ายืนยัน/กรอกเอง" ถ้าระบบพิสูจน์ไม่ได้ — ไม่มีแบบฟอร์มหรือหน้าลูกค้าตัวไหนของเซิร์ฟเวอร์เขียนแถวนี้เลย ผู้เขียนมีแค่ contacts.ts setOptOut กับการรวมลูกค้า:
 *    คนกดในแอป/เว็บ = STAFF · คีย์/AI = API · ค่าอื่นทั้งหมด (CUSTOMER_SELF PORTAL UNSUBSCRIBE SIGNUP_FORM LIFF WEB_FORM CHAT IMPORT) = แถวเก่าที่คีย์ภายนอกอ้างที่มาเอง (ก่อน C2b ข้อ 16) ⇒ "ผ่านระบบภายนอก" เหมือนกัน
 *    (กดเลิกรับจากอีเมล = แถวช่องทาง EMAIL ไม่ใช่แถวนี้)
 *  เมื่อเซิร์ฟเวอร์มีแบบฟอร์มที่เขียนแถวนี้เองจริง ค่อยเพิ่มคำ "ลูกค้ากรอกเอง" ให้ค่านั้น */
type From = "by_staff" | "by_outside" | "by_unknown";
const BY: Record<string, From> = { STAFF: "by_staff", ...Object.fromEntries(["API", "CUSTOMER_SELF", "PORTAL", "UNSUBSCRIBE", "SIGNUP_FORM", "LIFF", "WEB_FORM", "CHAT", "IMPORT"].map((k) => [k, "by_outside" as const])) };
/** ใต้แถวข่าวสาร: ใครบันทึก เมื่อไร · null = ไม่รู้ (ไม่มา · ไม่เคยถาม · บันทึกล่าสุดไม่ตรงกับค่าที่ใช้อยู่ = ไม่อ้าง · เพิ่งกดและยังไม่ได้เวลาจากเซิร์ฟเวอร์) · ที่มาที่ไม่รู้จัก = คำกลาง ไม่เดา */
export function marketingFrom(p: Pick<ContactFull, "optOut" | "marketing">): { by: From; at: string } | null {
  const m = p.marketing;
  return m && m.at && m.granted === !p.optOut ? { by: BY[m.source] ?? "by_unknown", at: m.at } : null;
}

export type Choice = { key: "yes" | "no"; yes: boolean; label: "marketingYes" | "marketingNo" | "trackingYes" | "trackingNo" | "consentYes" | "consentNo" };
/** ปุ่มของแต่ละแถว (ค่าตายตัว) */
export function choicesOf(row: ConsentRow): readonly [Choice, Choice] {
  const kind = row === "marketing" || row === "tracking" ? row : "consent";
  return [
    { key: "yes", yes: true, label: `${kind}Yes` },
    { key: "no", yes: false, label: `${kind}No` },
  ];
}
/** ความยินยอมรายช่องทาง: เลือกได้สองอย่าง · "ยังไม่เคยถาม" แสดงอย่างเดียว */
export type ChannelState = "consentYes" | "consentNo" | "consentUnknown";
export const channelState = (granted: ConsentChannel["granted"]): ChannelState => (granted === null ? "consentUnknown" : granted ? "consentYes" : "consentNo");

// ── ปุ่ม → คำสั่ง → ข้อมูลบนจอ ──
const withContact = (d: ContactFetch, p: Partial<ContactFull>): ContactFetch => ({ ...d, contact: { ...d.contact, ...p } });
/** คำตอบต้องยืนยันค่าที่ส่ง — ไม่มีค่า/คนละค่า = ยังไม่รู้ผล (ไปโหลดของจริง) ห้ามขึ้นว่าบันทึกแล้ว */
const confirm = (got: unknown, sent: boolean): void => {
  if (got !== sent) throw new Error("not_confirmed");
};
export type ConsentCommand = {
  /** ชื่อช่องของรหัสกันกดซ้ำ */
  name: string;
  body: boolean | { yes: boolean; was: ConsentWas };
  go(s: Scope, contactId: string, key: string): Promise<unknown>;
  patch(d: ContactFetch, r?: unknown): ContactFetch;
};
/** แถว + ค่าที่ผู้ใช้กด (`yes` = ลูกค้ายอมรับ) → op contacts.setOptOut · contacts.setTrackingOptOut · contacts.consents.set */
export function consentCommand(row: ConsentRow, yes: boolean, /** ลูกค้าที่เห็นบนจอตอนส่ง (รายช่องทางส่ง `expected`) */ seen?: ContactFull | null): ConsentCommand {
  const optOut = !yes;
  if (row === "marketing")
    return { name: "optout", body: optOut, go: async (s, id, k) => confirm((await crmApi.setOptOut(s, id, optOut, k))?.marketingOptOut, optOut), // เวลา/ที่มาจริงมาจากการโหลดซ้ำ (consentSheet.ts) · ระหว่างนั้นปุ่มที่กดต้องไฮไลต์แล้ว
      patch: (d) => withContact(d, { optOut, ...(d.contact.marketing === undefined ? {} : { marketing: { granted: !optOut, source: "STAFF", at: "" /* เวลาเครื่องไม่ใช่หลักฐาน */ } }) }) };
  if (row === "tracking")
    return { name: "tracking", body: optOut, go: async (s, id, k) => confirm((await crmApi.setTracking(s, id, optOut, k))?.trackingOptOut, optOut), patch: (d) => withContact(d, { trackingOptOut: optOut }) };
  const channel = row.slice(3);
  const was = consentExpected(seen, channel);
  return {
    name: `consent:${channel}`,
    body: was ? { yes, was } : yes,
    go: async (s, id, k) => {
      const r = await crmApi.setConsent(s, id, channel, yes, k, was);
      confirm(r?.granted, yes);
      return r;
    },
    // `at` ของคำตอบ = `expected` ของการกดครั้งถัดไป
    patch: (d, r) => {
      const at = (r as { at?: string | null } | undefined)?.at;
      return withContact(d, { channels: d.contact.channels.map((x) => (x.channel === channel ? { ...x, granted: yes, ...(at === undefined ? {} : { at }) } : x)) });
    },
  };
}
