// consent.ts — สกิลงานบุคคลกับ "แอปภายนอกที่คนเชื่อมเอง" (OAuth ของ Leka MCP) — HRAPI-SYNC (22 ธ.ค. 2569) · pure ไม่มี import
//
//   คนต้องติ๊กสกิลงานบุคคล **เอง** บนหน้าความยินยอม (ไม่ติ๊กไว้ให้ · บอกตรง ๆ ว่าแอปจะอ่านอะไรได้ และข้อมูลออกจากเลขา)
//   การติ๊กบนหน้าฉบับนี้ = เก็บรหัสสกิล + เครื่องหมาย HR_CONSENT_MARK ใน McpOAuthGrant.skills
//   🔴 การเชื่อมเก่า (skills = null · หรือมี "hr" ที่เคยติ๊กไว้ให้อัตโนมัติก่อนหน้าฉบับนี้ = ไม่มีเครื่องหมาย) ไม่ได้สกิลงานบุคคลใดเลย จนกว่าจะเชื่อมใหม่
//   เปลี่ยนขอบเขตของสกิลจนต้องถามใหม่ ⇒ ขึ้นเลขเครื่องหมาย
export const HR_OP_SKILLS = ["hr", "hr_time", "hr_payroll", "hr_settings", "hr_self"] as const;
export type HrSkillId = (typeof HR_OP_SKILLS)[number];
export const HR_CONSENT_MARK = "hr:consent-1";

export const isHrSkillId = (id: string): id is HrSkillId => (HR_OP_SKILLS as readonly string[]).includes(id);

/** การเชื่อมนี้ได้รับอนุญาตให้ใช้สกิลงานบุคคลนี้ไหม (จากรายการที่เก็บไว้ · null/ไม่มีเครื่องหมาย = ไม่ได้) */
export function hrGrantHasSkill(skills: Iterable<string> | null | undefined, skill: string): boolean {
  if (!skills || !isHrSkillId(skill)) return false;
  const s = new Set(skills);
  return s.has(HR_CONSENT_MARK) && s.has(skill);
}

/** ความยินยอมเรื่องงานบุคคลของการเชื่อม a กว้างกว่า b ไหม (มีหัวข้อที่ b ไม่มี · หรือหัวข้อเท่ากันแต่ a เสนองานได้) — F4: เชื่อมใหม่แบบแคบลง = ถอนของเดิม */
export function hrConsentWider(a: { skills: readonly string[] | null; propose: boolean }, b: { skills: readonly string[] | null; propose: boolean }): boolean {
  const held = HR_OP_SKILLS.filter((s) => hrGrantHasSkill(a.skills, s));
  return held.some((s) => !hrGrantHasSkill(b.skills, s)) || (held.length > 0 && a.propose && !b.propose);
}

/** สิ่งที่แอปจะอ่านได้ต่อสกิล (ภาษาคนทั่วไป) — เปลี่ยน op ที่อ่านข้อมูลชนิดใหม่ ต้องแก้ที่นี่ด้วย */
export const HR_CONSENT_TEXT: Readonly<Record<HrSkillId, { th: string; en: string }>> = {
  hr: {
    th: "รายชื่อพนักงาน ประวัติการจ้าง ทดลองงาน เหตุผลที่ออก วันนี้ใครเข้างาน มาสาย ขาดงานหรือลาอะไร ใบลาที่รออนุมัติพร้อมประเภทการลา (รวมลาป่วย) วันลาคงเหลือ รายงานงานบุคคล ค่าแรงรวมและยอดขายของร้าน เท่าที่คุณมีสิทธิ์ดู (เงินเดือนรายคนต้องติ๊กหัวข้อเงินเดือนด้วย)",
    en: "Staff list, employment history, probation, why someone left, who is at work, late, absent or on which leave today, leave requests waiting for approval with their type (including sick leave), leave balances, HR reports, total labour cost and the shop's sales, as far as you may see them (pay of a person needs the payroll topic too)",
  },
  hr_time: {
    th: "ตารางกะ เวลาเข้าออก ใบลาและประเภทการลา (รวมลาป่วย) โอที คำขอแก้เวลาและสลับกะพร้อมเหตุผล ของพนักงานที่คุณดูแล (ยอดเงินในคำขอและเงินเดือนต้องติ๊กหัวข้อเงินเดือนด้วย)",
    en: "Shifts, clock-in and clock-out times, leave and its type (including sick leave), overtime, time corrections and shift swaps with their reasons, of the staff you manage (money in requests and salaries need the payroll topic too)",
  },
  hr_payroll: {
    th: "เงินเดือน สลิป รอบเงินเดือน ค่าแรงและยอดขายรายวันรายชั่วโมง รายงานค่าจ้างและภาษี ยอดเงินโอที เงินเพิ่มและเงินหัก ยอดยกมาต้นปี หนังสือรับรอง และรายการไฟล์โอนกับแบบยื่นที่สร้างไว้ (ไม่ใช่ตัวไฟล์) ของพนักงานที่คุณมีสิทธิ์ดู",
    en: "Salaries, payslips, payroll runs, labour cost and sales by day and hour, wage and tax reports, overtime pay, additions and deductions, opening year-to-date figures, certificates, and the list of bank and filing files already made (not the files themselves), of the staff whose pay you may see",
  },
  hr_settings: {
    th: "ค่าตั้งงานบุคคล วันหยุด ประเภทการลา กติกาโอทีและมาสาย เป้าค่าแรงต่อยอดขาย จุดลงเวลา และรายชื่อคีย์ API",
    en: "HR settings, holidays, leave types, overtime and lateness rules, labour cost targets, clock-in points and the list of API keys",
  },
  hr_self: {
    th: "ข้อมูลของคุณเอง: สลิปเงินเดือน หนังสือรับรอง ใบเตือนและบันทึกถึงคุณ วันลาและคำขอต่าง ๆ พร้อมเหตุผล ตารางงาน เวลาเข้าออก และชื่อเพื่อนร่วมงานในกะ",
    en: "Your own data: payslips, certificates, warnings and notes to you, leave and other requests with their reasons, work schedule, clock-in and clock-out times, and the names of colleagues on your shifts",
  },
};
/** คนนี้ได้เครื่องมือในหัวข้อนี้ไม่เกินเท่านี้ ⇒ บอกชื่องานทีละอย่างแทนคำอธิบายรวม */
const LIST_UP_TO = 6;
/**
 * L6 ▸ คำอธิบายหัวข้อสำหรับ "คนนี้": พนักงานทั่วไปติ๊ก "กะ เวลา ลา" แล้วได้แค่ยกเลิกใบลา — ต้องไม่บอกว่าแอปจะอ่านกะ โอที และเหตุผลของคนที่ดูแล
 *   อ่านได้อย่างน้อยหนึ่งอย่างและได้หลายเครื่องมือ = คำอธิบายรวม (+ "ตามสิทธิ์ของคุณในร้าน") · ได้ไม่กี่อย่างหรืออ่านไม่ได้เลย = เฉพาะงานที่ได้จริง
 */
export function hrConsentTextFor(skill: HrSkillId, own: readonly { name: string; th: string | null; read: boolean }[]): { th: string; en: string } {
  const all = HR_CONSENT_TEXT[skill];
  if (own.length > LIST_UP_TO && own.some((t) => t.read)) return { th: `${all.th} · ตามสิทธิ์ของคุณในร้าน`, en: `${all.en}. Limited to what you may do in this shop` };
  const names = own.map((t) => t.name.replace(/^hr_/, "").replace(/_/g, " "));
  return { th: `ตามสิทธิ์ของคุณในร้าน แอปทำได้เฉพาะ: ${own.map((t, i) => `${t.th ?? names[i]}${t.read ? "" : " (เสนอให้คุณยืนยัน)"}`).join(" · ")}`, en: `With your rights in this shop the app can only: ${names.map((n, i) => `${n}${own[i]!.read ? "" : " (proposed, you confirm)"}`).join(", ")}` };
}
/** ข้อความรวมเหนือรายการ — `{app}` = ชื่อแอป */
export const HR_CONSENT_NOTICE = {
  th: "ข้อมูลที่แอปอ่านจะถูกส่งออกจากเลขาไปยัง “{app}” ซึ่งเป็นบริการของผู้อื่น — ติ๊กเฉพาะเรื่องที่คุณยอมให้แอปนี้เห็น · แอปเสนองานในเรื่องที่ติ๊กได้ด้วย แต่จะมีผลเมื่อคุณกดยืนยันในแอปเลขาเท่านั้น",
  en: "What the app reads leaves Lekha and goes to “{app}”, a service run by someone else. Tick only what you want it to see. The app can also propose work in the topics you tick; nothing takes effect until you confirm it in the Lekha app.",
} as const;
/** เครื่องมือของสกิลที่การเชื่อมนี้ไม่ได้รับอนุญาต */
export const HR_GRANT_SKILL_TH = "แอปนี้ยังไม่ได้รับอนุญาตให้ใช้ข้อมูลงานบุคคลส่วนนี้ — ตัดการเชื่อมแล้วเชื่อมใหม่ โดยติ๊กหัวข้องานบุคคลที่ต้องการบนหน้าอนุญาต";
/** หัวข้อเงินเดือนไม่ได้ติ๊ก ⇒ เครื่องมือของหัวข้ออื่นตอบโดยไม่มียอดเงิน */
export const HR_GRANT_PAY_TH = "ไม่ได้แสดงยอดเงิน เพราะแอปนี้ไม่ได้รับอนุญาตเรื่องเงินเดือน — ถ้าต้องการ ให้ตัดการเชื่อมแล้วเชื่อมใหม่โดยติ๊กหัวข้อเงินเดือนด้วย";
/** ผู้เรียกที่ไม่ใช่คนในแอป คีย์ API หรือแอปที่คนเชื่อม (N8) */
export const HR_UNKNOWN_CALLER_TH = "ไม่รู้ว่าใครเป็นผู้เรียกใช้ จึงเปิดข้อมูลงานบุคคลให้ไม่ได้";
export const HR_GRANT_READ_ONLY_TH = "แอปนี้ได้รับอนุญาตแบบอ่านอย่างเดียว จึงเสนองานให้ไม่ได้ — ตัดการเชื่อมแล้วเชื่อมใหม่โดยไม่เลือก \"อ่านอย่างเดียว\"";
