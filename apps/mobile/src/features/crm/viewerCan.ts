// ธงสิทธิ์ของคนที่เปิดดู (`viewerCan` · C2b) — ล้วน ไม่แตะ React · 🔴 ที่เดียวที่แปลธงเป็น "แสดง/ซ่อน/ปิด"
//   ธง false = กดแล้ว 403 แน่ ⇒ แถวเมนูซ่อน · ปุ่มหลักปิดพร้อมเหตุผล
//   ธงไม่มา (เซิร์ฟเวอร์รุ่นก่อน) = undefined ⇒ แสดงตามเดิม แล้วรับ 403 แบบเดิม
import type { CrmKey } from "./strings";

type Flags<K extends string> = Partial<Record<K, boolean>>;
export type DealCan = Flags<"move" | "completeTask" | "note" | "edit" | "reopen" | "lines" | "quote" | "invoice" | "reassign" | "forecast" | "delete" | "changePipeline">;
/** `update` = ทุกช่องยกเว้นบริษัท · `linkCompany` = เปลี่ยน/ถอดบริษัท */
export type ContactCan = Flags<"update" | "linkCompany" | "setLeadStatus" | "setConsents" | "archive" | "restore" | "setOwner" | "eraseRequest" | "eraseCancel">;
export type CompanyCan = Flags<"update" | "archive" | "restore" | "setOwner" | "setParent">;
export type ActCan = Flags<"complete" | "create">;
/** `move` = การ์ดที่ยังเปิดอยู่ · `seesOthers` = เห็นกว้างกว่าของตัวเอง */
export type BoardCan = Flags<"move" | "create" | "seesOthers">;

/** ช่อง `viewerCan` ของคำตอบ → `{ can }` · ไม่มา = {} (ไม่มีคีย์) · รับเฉพาะ true/false */
export function canOf<C extends object>(x: unknown): { can?: C } {
  if (typeof x !== "object" || x === null) return {};
  return { can: Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v === "boolean")) as C };
}
/** ธงไม่มา = ไม่ห้าม */
export const allowed = (flag: boolean | undefined): boolean => flag !== false;

// ───────── เมนู ⋯ ของลูกค้า/บริษัท ─────────
export type ContactRow = "restore" | "edit" | "new-deal" | "status" | "tags" | "owner" | "consent" | "archive" | "erase";
/** ป้ายใช้คีย์แก้ลูกค้าตัวเดียวกับ `update` (contacts.setTags) · เปิดดีลใหม่ไม่มีธงใน contacts.get ⇒ แสดงเสมอ
 *  ลบข้อมูลส่วนบุคคล = มี `erasePreview` เท่านั้น (ไม่ใช่ธง: เซิร์ฟเวอร์รุ่นก่อนต้องไม่มีแถวนี้) */
export function contactMenu(p: { archived: boolean; can?: ContactCan; erasePreview?: unknown }): ContactRow[] {
  const c = p.can ?? {};
  const rows: [ContactRow, boolean | undefined][] = p.archived ? [["restore", c.restore]] : [["edit", c.update], ["new-deal", undefined], ["status", c.setLeadStatus], ["tags", c.update], ["owner", c.setOwner], ["consent", c.setConsents], ["archive", c.archive]];
  return [...rows.filter(([, f]) => allowed(f)).map(([k]) => k), ...(p.erasePreview ? (["erase"] as const) : [])];
}
export type CompanyRow = "restore" | "edit" | "owner" | "archive";
export function companyMenu(d: { archived: boolean; can?: CompanyCan }): CompanyRow[] {
  const c = d.can ?? {};
  const rows: [CompanyRow, boolean | undefined][] = d.archived ? [["restore", c.restore]] : [["edit", c.update], ["owner", c.setOwner], ["archive", c.archive]];
  return rows.filter(([, f]) => allowed(f)).map(([k]) => k);
}
/** เมนู ⋯ ที่ไม่มีแถวเลยพูดว่าอะไร (ลูกค้า · บริษัท · ดีล ใช้กติกาเดียวกัน) · null = มีแถว */
export const menuNone = (rows: number, archived = false): CrmKey | null => (rows ? null : archived ? "restoreAsk" : "menuNothing");
/** จุดที่กดแก้ได้บนจอลูกค้า: แถวผู้ดูแล · แถวเพิ่มงาน — เก็บเข้าคลังแล้ว = ไม่มี */
export const contactTaps = (x: { archived: boolean; can?: ContactCan; acts?: ActCan }): { owner: boolean; addTask: boolean } => ({ owner: !x.archived && allowed(x.can?.setOwner), addTask: !x.archived && allowed(x.acts?.create) });
/** ปุ่ม "จดโน้ต" ใต้จอลูกค้า: มีเบอร์ = ปุ่มรองคู่ปุ่มโทร · ไม่มีเบอร์ = ปุ่มหลัก · จดไม่ได้: ปุ่มรองซ่อน ปุ่มหลักปิดพร้อมเหตุผล */
export const noteButton = (x: { phone: boolean; create: boolean | undefined }): "main" | "second" | "off" | "none" => (allowed(x.create) ? (x.phone ? "second" : "main") : x.phone ? "none" : "off");

/** ชวนเปลี่ยนสถานะหลังบันทึกสายได้ไหม: ธงมา = ใช้ธง · ไม่มา = กติกาเดิม (`guess`) */
export const leadRight = (flag: boolean | undefined, guess: () => boolean): boolean => flag ?? guess();

/** เหตุผลใต้ปุ่มที่ปิดเพราะสิทธิ์ (null = กดได้) */
export const whyOff = (flag: boolean | undefined, why: CrmKey): CrmKey | null => (allowed(flag) ? null : why);
