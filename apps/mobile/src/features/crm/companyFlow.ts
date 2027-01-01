// เพิ่มบริษัท: ดูชื่อคล้ายก่อนเพิ่ม (C2b `force`) — ล้วน ไม่แตะ React
//   `look` = เซิร์ฟเวอร์รู้จัก `force` (customers.ts modern) · รุ่นก่อนไม่รู้จัก ⇒ ไม่ส่ง และทำแบบเดิม (เพิ่มเลยแล้วเตือนทีหลัง)
import { sameKey, unsureOf } from "./net";
import type { CrmKey } from "./strings";
import type { CompanyCreated } from "./wire";

/** เนื้อที่ส่ง · `sure` = ผู้ใช้เห็นรายชื่อแล้วยืนยันว่าคนละบริษัท (เนื้อต่างกัน = รหัสกันกดซ้ำใหม่เอง) */
export const companyBody = (name: string, x: { look: boolean; sure: boolean }): { name: string; force?: boolean } => ({ name, ...(x.look ? { force: x.sure } : {}) });

/** "สร้างต่อ" ครั้งก่อนไม่รู้ผล **และ**เซิร์ฟเวอร์จำคำตอบนั้นไว้กับรหัสแล้ว (422 ข้อความกลาง · idempotency_outcome_unknown · 5xx — idempotency.ts): รหัสเดิม = ได้คำตอบเดิมซ้ำ รหัสใหม่ = อาจได้บริษัทที่สอง
 *  ⇒ ครั้งถัดไปต้องดูรายชื่อก่อน (`force: false` ไม่เพิ่มเมื่อมีชื่อตรง/คล้าย) · ไม่ได้คำตอบเลย/ยังทำอยู่ = รหัสเดิมใช้ได้ ส่งซ้ำตรง ๆ ไม่ได้ของซ้ำ */
export const storedDoubt = (e: unknown): boolean => unsureOf(e) && !sameKey(e);
/** จำว่าครั้งก่อนค้างแบบนั้นไหม · เห็นรายชื่อล่าสุดแล้ว = จบ */
export function companyTries() {
  let doubt = false;
  /** มีครั้งที่ไม่รู้ผลค้างอยู่ (ทุกแบบ รวมเน็ตหลุด) — จนกว่าจะได้คำตอบที่ไม่มีข้อสงสัยก่อนหน้า */
  let unclear = false;
  return {
    /** ส่งแบบ "ยืนยันแล้ว" ได้ไหม */
    sure: (yes: boolean): boolean => yes && !doubt,
    failed(e: unknown): void {
      doubt ||= storedDoubt(e);
      unclear ||= unsureOf(e);
    },
    /** ได้คำตอบ · คืน true = คำตอบนี้มาหลังครั้งที่ไม่รู้ผล (บอกให้ดูว่าบริษัทที่เพิ่งเพิ่มอยู่ในรายชื่อหรือยัง) */
    answered(): boolean {
      const was = doubt;
      doubt = false;
      unclear = was;
      return was;
    },
    /** บรรทัดรองของหน้าถาม "…ยังไม่ได้เพิ่ม" · อาจเพิ่มไปแล้ว = ไม่พูด (เหลือคำเตือนบรรทัดเดียว) */
    askSub: (): CrmKey | null => (unclear ? null : "companyAskSub"),
  };
}

export type Like = { id: string; name: string | null };
export type CompanyNext = { do: "done" } | { do: "same"; id: string } | { /** ยังไม่ได้เพิ่ม ถามก่อน */ do: "ask"; like: Like[] } | { /** เพิ่มแล้ว แต่มีที่คล้าย */ do: "warn"; like: string[] };
/** ทำอะไรต่อหลังได้คำตอบ · ยืนยันเองแล้ว = ไม่เตือนซ้ำ */
export function companyNext(r: CompanyCreated, sure: boolean): CompanyNext {
  if (r.kind === "exists") return { do: "same", id: r.id };
  if (r.kind === "ask") return { do: "ask", like: r.like };
  return r.kind === "similar" && !sure ? { do: "warn", like: r.like } : { do: "done" };
}
