// api-bundles.ts — ชุดสิทธิ์ของคีย์ API ที่ "หน้าจอออกคีย์" ให้เลือก (HRAPI-0 รอบแก้ · N6) — pure ใช้ได้ทั้ง client/server
//
// 🔴 สวิตช์เดียว: ชุดงานเขียน 3 ชุดยังไม่มี op ครบ — ถ้าให้ออกตอนนี้ คีย์จะมีอำนาจเพิ่มเองทุกครั้งที่ใบถัดไปขึ้น โดยเจ้าของร้านไม่ได้ยินยอมใหม่
//    ใบรวมท้ายสุดของ RUN HR API เปลี่ยนเป็น true ที่เดียวนี้ (เซิร์ฟเวอร์ hr/api/keys.ts รู้จักทุกชุดเสมอ)
export const HR_NEW_BUNDLES_VISIBLE: boolean = false;

export const HR_ALL_BUNDLES = ["hr-read", "hr-leave", "hr-operate", "hr-admin", "hr-payroll-read", "hr-payroll-manage"] as const; // ลำดับ: งานทั่วไปก่อน · เงินเดือน (ต้องยินยอม) ท้ายสุด
export type HrBundleId = (typeof HR_ALL_BUNDLES)[number];
const NEW_BUNDLES: ReadonlySet<string> = new Set(["hr-operate", "hr-admin", "hr-payroll-manage"]);
/** ชุดที่ฟอร์มออกคีย์แสดง */
export const HR_OFFERED_BUNDLES: readonly HrBundleId[] = HR_ALL_BUNDLES.filter((b) => HR_NEW_BUNDLES_VISIBLE || !NEW_BUNDLES.has(b));
