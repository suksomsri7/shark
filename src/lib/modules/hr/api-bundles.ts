// api-bundles.ts — ชุดสิทธิ์ของคีย์ API ที่ "หน้าจอออกคีย์" ให้เลือก (HRAPI-0 รอบแก้ · N6) — pure ใช้ได้ทั้ง client/server
//
// 🔴 สวิตช์เดียว: ชุดงานเขียน 3 ชุดมี op ครบแล้ว (HRAPI-INT-2B) แต่ยังซ่อนไว้จนกว่าเจ้าของจะตรวจข้อความของแต่ละชุด (messages hr.apiKeys.bundleDesc)
//    เจ้าของอนุมัติแล้วเปลี่ยนเป็น true ที่เดียวนี้ (เซิร์ฟเวอร์ hr/api/keys.ts รู้จักทุกชุดเสมอ)
export const HR_NEW_BUNDLES_VISIBLE: boolean = false;

export const HR_ALL_BUNDLES = ["hr-read", "hr-leave", "hr-operate", "hr-admin", "hr-payroll-read", "hr-payroll-manage"] as const; // ลำดับ: งานทั่วไปก่อน · เงินเดือน (ต้องยินยอม) ท้ายสุด
export type HrBundleId = (typeof HR_ALL_BUNDLES)[number];
const NEW_BUNDLES: ReadonlySet<string> = new Set(["hr-operate", "hr-admin", "hr-payroll-manage"]);
/** ชุดที่ฟอร์มออกคีย์แสดงเมื่อสวิตช์เป็น `visible` (ข้อสอบลองทั้งสองค่า) */
export const offeredHrBundles = (visible: boolean): readonly HrBundleId[] => HR_ALL_BUNDLES.filter((b) => visible || !NEW_BUNDLES.has(b));
/** ชุดที่ฟอร์มออกคีย์แสดง */
export const HR_OFFERED_BUNDLES: readonly HrBundleId[] = offeredHrBundles(HR_NEW_BUNDLES_VISIBLE);
