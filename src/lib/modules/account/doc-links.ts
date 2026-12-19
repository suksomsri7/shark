// doc-links.ts — UR8 (audit 1214) ตัวสร้างลิงก์ "หน้าเอกสาร" กลางตัวเดียว สำหรับเอกสารทุกชนิด
//   pure (ไม่มี prisma) ⇒ ใช้ได้ทั้ง server component, client component และโค้ดฝั่ง lib (ปฏิทิน · สมุดรายวัน · ตรวจสอบ)
//   เดิมแต่ละที่ต่อสตริงเอง `/docs/<type>/<id>` ⇒ เอกสารฝั่งจ่าย (มี slug ของตัวเอง) และ 50 ทวิ เปิดแล้ว 404
import type { AccountDocType } from "@prisma/client";
import { EXP_ROUTE } from "./doc-routes";

/** `base` = `/app/sys/<systemId>/account` (ไม่มี / ท้าย) หรือ "" เมื่อต้องการ path สัมพัทธ์ใต้ /account (เช่น `expense/<id>`) */
export function accountDocHref(base: string, docType: AccountDocType | string, id: string): string {
  const prefix = base ? `${base}/` : "";
  // 50 ทวิ ไม่มีหน้าเอกสารใต้ /docs — หน้าของมันคือใบรับรองที่ /wht/<id>/print (G7)
  if (docType === "WHT_CERT") return `${prefix}wht/${id}/print`;
  const slug = EXP_ROUTE[docType as AccountDocType];
  return slug ? `${prefix}${slug}/${id}` : `${prefix}docs/${docType}/${id}`;
}

/** ลิงก์เต็มจาก systemId (สำหรับโค้ดที่ไม่มี base ในมือ เช่น ปฏิทิน) */
export function accountDocHrefFor(systemId: string, docType: AccountDocType | string, id: string): string {
  return accountDocHref(`/app/sys/${systemId}/account`, docType, id);
}
