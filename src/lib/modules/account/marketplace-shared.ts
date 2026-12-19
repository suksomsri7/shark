// marketplace-shared.ts — ACC T6.9 (เลน 2) ▸ ค่าคงที่ที่หน้าจอฝั่งเครื่องใช้ได้ (ไม่มีโค้ดฐานข้อมูล)
export const PLATFORMS = ["SHOPEE", "LAZADA", "TIKTOK", "OTHER"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_LABEL: Record<Platform, string> = { SHOPEE: "Shopee", LAZADA: "Lazada", TIKTOK: "TikTok Shop", OTHER: "แพลตฟอร์มอื่น" };

export const MKT_FIELDS = ["orderId", "orderDate", "sale", "platformFee", "commission", "shipping", "voucherPlatform", "voucherSeller", "payout"] as const;
export type MktField = (typeof MKT_FIELDS)[number];
export const MKT_FIELD_LABEL: Record<MktField, string> = {
  orderId: "เลขคำสั่งซื้อ",
  orderDate: "วันที่คำสั่งซื้อ",
  sale: "ยอดขาย (ราคาสินค้าเต็ม)",
  platformFee: "ค่าธรรมเนียมแพลตฟอร์ม",
  commission: "ค่าคอมมิชชัน",
  shipping: "ค่าขนส่งที่หักร้าน",
  voucherPlatform: "ส่วนลดที่แพลตฟอร์มออก",
  voucherSeller: "ส่วนลดที่ร้านออก",
  payout: "ยอดโอนให้ร้าน",
};
export type MktMapping = Partial<Record<MktField, string>>;

