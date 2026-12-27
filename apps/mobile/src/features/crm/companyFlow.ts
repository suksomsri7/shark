// เพิ่มบริษัท: ดูชื่อคล้ายก่อนเพิ่ม (C2b `force`) — ล้วน ไม่แตะ React
//   `look` = เซิร์ฟเวอร์รู้จัก `force` (customers.ts modern) · รุ่นก่อนไม่รู้จัก ⇒ ไม่ส่ง และทำแบบเดิม (เพิ่มเลยแล้วเตือนทีหลัง)
import type { CompanyCreated } from "./wire";

/** เนื้อที่ส่ง · `sure` = ผู้ใช้เห็นรายชื่อแล้วยืนยันว่าคนละบริษัท (เนื้อต่างกัน = รหัสกันกดซ้ำใหม่เอง) */
export const companyBody = (name: string, x: { look: boolean; sure: boolean }): { name: string; force?: boolean } => ({ name, ...(x.look ? { force: x.sure } : {}) });

export type Like = { id: string; name: string | null };
export type CompanyNext = { do: "done" } | { do: "same"; id: string } | { /** ยังไม่ได้เพิ่ม ถามก่อน */ do: "ask"; like: Like[] } | { /** เพิ่มแล้ว แต่มีที่คล้าย */ do: "warn"; like: string[] };
/** ทำอะไรต่อหลังได้คำตอบ · ยืนยันเองแล้ว = ไม่เตือนซ้ำ */
export function companyNext(r: CompanyCreated, sure: boolean): CompanyNext {
  if (r.kind === "exists") return { do: "same", id: r.id };
  if (r.kind === "ask") return { do: "ask", like: r.like };
  return r.kind === "similar" && !sure ? { do: "warn", like: r.like } : { do: "done" };
}
