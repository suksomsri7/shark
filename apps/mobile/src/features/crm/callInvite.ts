// หลังบันทึกสายสำเร็จ: ลูกค้ายังเป็น "ใหม่" ⇒ ชวนเปลี่ยนเป็น "ติดต่อแล้ว" (มติเจ้าของ 26 ธ.ค.) — ล้วน ไม่แตะ React · 🔴 ชวนเท่านั้น ไม่เปลี่ยนเอง
import type { Why } from "./api";
import type { ContactFull } from "./wire";

export type LeadNow = Pick<ContactFull, "lead" | "archived" | "can">;

// ── สิทธิ์แก้ลูกค้า ── ธงของเซิร์ฟเวอร์มาก่อน (viewerCan.ts leadRight) · ที่นี่ใช้เมื่อธงไม่มา (เซิร์ฟเวอร์รุ่นก่อน): ใช้เฉพาะที่รู้แน่ · ไม่รู้ = ไม่ชวน
//   เจ้าของ/ผู้จัดการมีสิทธิ์นี้เสมอ (crm/access.ts crmCan) · พนักงาน = เคยแก้ลูกค้าสำเร็จ/เคยถูกปฏิเสธ ในการเปิดแอปครั้งนี้
const learned = new Map<string, boolean>();
/** ผลของคำสั่งแก้ลูกค้า (คีย์เดียวกันทุกคำสั่ง: crm.contact.update) · `who` = คน+ร้าน */
export const learnEditRight = (who: string, ok: boolean): void => void learned.set(who, ok);
export const canEditContact = (who: string, role: string | null | undefined): boolean => learned.get(who) ?? (role === "OWNER" || role === "MANAGER");

/** ควรชวนไหม · `logged` = ผลของการบันทึกสาย (null = สำเร็จแน่) · `now` = ค่าที่เพิ่งโหลดหลังบันทึก (null = โหลดไม่ได้) · `asked` = ชวนไปแล้วสำหรับการบันทึกนี้ */
export const shouldInvite = (x: { logged: Why | null; canEdit: boolean; now: LeadNow | null; asked: boolean }): boolean => x.logged === null && x.canEdit && !x.asked && !!x.now && x.now.lead === "NEW" && !x.now.archived && x.now.can?.setLeadStatus !== false;

/** รอค่าล่าสุดไม่เกินนี้ (เน็ตช้า = ปิดแผ่นตามปกติ ไม่ชวน) */
export const INVITE_WAIT_MS = 2500;
const asked = new Set<string>();
/** บันทึกสาย แล้วถามว่าควรชวนไหม · อ่านลูกค้าไม่ได้/ช้า ไม่กระทบผลของการบันทึก */
export async function logThenAsk(d: { log(): Promise<{ activityId: string } | Why>; canEdit(): boolean; read(): Promise<LeadNow>; sleep(ms: number): Promise<void> }): Promise<{ why: Why | null; invite: boolean }> {
  const r = await d.log();
  if (!("activityId" in r)) return { why: r, invite: false };
  const facts = { logged: null, canEdit: d.canEdit(), asked: asked.has(r.activityId) };
  if (!facts.canEdit || facts.asked) return { why: null, invite: false };
  const now = await Promise.race([d.read().catch(() => null), d.sleep(INVITE_WAIT_MS).then(() => null)]);
  const invite = shouldInvite({ ...facts, now });
  if (invite) asked.add(r.activityId);
  return { why: null, invite };
}

/** `seen` = ลูกค้าที่เพิ่งอ่านหลังบันทึกสาย (เซิร์ฟเวอร์กันทับด้วย `expected` ได้) ⇒ ส่งเลย ไม่อ่านก่อน · ชน = อ่านค่าจริง · null = เซิร์ฟเวอร์รุ่นก่อน อ่านก่อนเขียนแบบเดิม
 *  กด "เปลี่ยน": ดูค่าจริงก่อน — คนอื่นเลื่อนไปไกลกว่านั้นแล้วต้องไม่ถูกดึงกลับ · เป็น "ติดต่อแล้ว" อยู่แล้ว (ครั้งก่อนสำเร็จแต่ไม่ได้คำตอบ) = จบ
 *  `tried` = เคยส่งแล้วไม่รู้ผล ⇒ อ่านไม่ได้ก็ยังพูดไม่ได้ว่ายังไม่ได้บันทึก
 *  🔴 `tell` = บอกจอข้างหลังทุกทางที่ค่าบนจออาจไม่ตรงแล้ว: ค่าจริงที่รู้ (แถวใหม่) หรือ null = ไม่รู้ผล ให้จอถามเอง */
export async function markContacted<P extends LeadNow>(d: { seen?: P | null; tried: boolean; read(): Promise<P>; write(): Promise<Why | null>; whyRead(e: unknown): Why; tell(now: P | null): void }): Promise<{ why: Why | null; moved: "status" | "archived" | null }> {
  let clash: Why | null = null;
  if (d.seen) {
    clash = await d.write();
    if (!clash) d.tell({ ...d.seen, lead: "CONTACTED" });
    else if (clash.unsure) d.tell(null);
    if (!clash?.clash) return { why: clash, moved: null };
  }
  let now: P;
  try {
    now = await d.read();
  } catch (e) {
    const w = d.whyRead(e);
    return { why: d.tried ? w : { ...w, unsure: false }, moved: null };
  }
  if (now.lead !== "NEW" || now.archived) {
    d.tell(now);
    return { why: null, moved: now.lead === "CONTACTED" ? null : now.lead === "NEW" ? "archived" : "status" };
  }
  if (clash) return { why: clash, moved: null }; // ถูกเปลี่ยนกลับมาเป็น "ใหม่" ระหว่างนั้น: ให้คนกดเอง ไม่ส่งทับ
  const why = await d.write();
  if (!why) d.tell({ ...now, lead: "CONTACTED" });
  else if (why.unsure) d.tell(null);
  return { why, moved: null };
}
