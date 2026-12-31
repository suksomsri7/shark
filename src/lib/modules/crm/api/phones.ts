// phones.ts — เบอร์ลูกค้าที่แนบไปกับคำตอบของคำสั่งอื่น (งาน · ดีล · คนในบริษัท) (native C2b)
//
// 🔴 ทางเดียวที่คำสั่งใส่เบอร์ลงคำตอบ: การมองเห็น + คีย์ `crm.contact.read` ตัดสินที่ `contacts.phonesOf` (มองไม่เห็น = ไม่มีเบอร์)
//    ร้านตั้งเบอร์เป็นข้อมูลอ่อนไหวและผู้เรียกดูไม่ได้: ประตูแอปปิดที่ตัวกรองของ `app-view.ts` (ทุกช่องในคำตอบ) · ผู้เรียกอื่นปิดที่นี่
//    🔴 op ที่ใช้ไฟล์นี้ต้องมี `filter` ในตารางประตูแอป (ข้อสอบ C7.2-S4.1)

import { actorVia, type ApiActor } from "@/lib/api/actor";
import * as contacts from "../contacts";
import { crmActorOf, crmCtxOf } from "./actor";
import { contactHidden } from "./app-view";
import { maskContactValue } from "./serialize";

export async function phonesFor(actor: ApiActor, contactIds: readonly (string | null | undefined)[]): Promise<Map<string, string>> {
  const found = await contacts.phonesOf(crmCtxOf(actor), crmActorOf(actor), contactIds);
  if (found.size === 0 || actorVia(actor) === "app" || !(await contactHidden(actor))) return found;
  return new Map([...found].map(([id, phone]) => [id, maskContactValue(phone)]));
}
