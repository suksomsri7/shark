// ticket/buyer-name.ts — ชื่อผู้ซื้อที่บริการเติมเมื่อลูกค้าออนไลน์ไม่กรอกชื่อ (pure · จอร้านใช้เทียบเพื่อแปลตามภาษา) · RUN TRIPS K1.3 b2c
// 🔴 ต้องเท่ากับ PUBLIC_DEFAULT_NAME ใน sellable-impl (ค่าในฐานเป็นไทย) — ชุดตรวจ k1.3b2c N-2 เทียบให้
const ONLINE_BUYER_DEFAULT = "ผู้ซื้อออนไลน์";
export const isOnlineBuyerDefault = (name: string): boolean => name === ONLINE_BUYER_DEFAULT;
