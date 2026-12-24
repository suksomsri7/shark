// stamp/index.ts — facade เดียวที่โมดูลอื่นได้รับอนุญาตให้ import (fitness F2)
//
// 🔴 ห่อบาง ๆ ล้วน: ห้ามมีตรรกะธุรกิจ (ตรรกะอยู่ที่ service.ts)
// 🔴 ผู้เรียกภายในโมดูลเอง (หน้า/action) import ไฟล์ย่อยตรงได้ตามปกติ
// ผู้เรียกจริงวันนี้: POS (สแตมป์หลังปิดบิล) · จอง (มาตามนัด) · สมาชิก (รวมคน) · cron (หมดอายุ)

export type {
  StampCtx,
  StampRuleConfig,
  StampRewardConfig,
  StampRefType,
  StampCardDto,
  StampCardStats,
  CreateCardInput,
  UpdateCardInput,
  AddStampInput,
  AddStampResult,
  ProgressDto,
  AutoStampResult,
  StampPreviewLine,
  StampPreviewCart,
  StampPreviewRow,
  UseStampsInput,
  UseStampsResult,
  RefundStampsInput,
} from "./service";

export { StampNotFoundError, StampForbiddenError, StampInputError, StampShortError, StampStateError } from "./errors";

export {
  /** สแตมป์การ์ดทั้งหมดของระบบสมาชิกนี้ + สถิติต่อใบ */
  listCards,
  getCard,
  /** สร้าง/แก้/เปิดปิดใบ (ต้องมีสิทธิ์ `member.loyalty.manage`) */
  createCard,
  updateCard,
  toggleCard,
  /** ประทับตรา — ทางเข้าเดียวของทั้งระบบ (พนักงานกด · ลูกค้าใส่ PIN · อัตโนมัติ) */
  addStamp,
  /** native M5a — ตรวจ PIN ของใบก่อนประทับ · เจ้าของของเหตุการณ์ตรา (ทางเข้าแอปใช้ตัดสินการมองเห็น) */
  staffPinCheck,
  customerOfStampEvent,
  /** ยกเลิกตรา 1 รายการ / ยกเลิกตราทั้งหมดของบิลที่ถูก void */
  voidStampEvent,
  voidStampsForSale,
  /** native M5a — คนประทับยกเลิกตราของตัวเองภายใน 2 นาที / ยกเลิกได้ถึงเมื่อไร */
  voidOwnStamp,
  ownUndoUntil,
  /** ใช้ตราบางส่วนแลกของรางวัล / คืนตราที่เคยใช้ (M2.4 — reward module เรียกผ่าน facade นี้) */
  useStamps,
  refundStamps,
  refundedStampsOf,
  /** native M5b — ตราที่ตัดไปจริงด้วยรหัสหนึ่ง (กี่ดวง · ใบไหน) */
  usedStampsOf,
  /** ใบสะสมของลูกค้า 1 คน (แผงสิทธิ์ที่หน้าขาย · LIFF · โปรไฟล์ 360) */
  progressFor,
  /** สถิติของใบเดียว {active, completed, rewardsPaid} */
  cardStats,
  /** ตราของใบจริงที่คืบหน้ามากที่สุด (ตัวอย่างการ์ดในหน้าตั้งค่า) */
  sampleStamps,
  /** "ตะกร้านี้จะได้ตราอะไรบ้าง" — อ่านอย่างเดียว (M2.7 wallet.quoteApply · แผงสิทธิ์ที่หน้าขาย M2.8) */
  previewForCart,
  /** ทางอัตโนมัติ: บิลปิดแล้ว / ลูกค้ามาตามนัด */
  autoStampFromSale,
  autoStampFromVisit,
  /** cron รายวัน — ใบที่ถึงวันหมดอายุทุกร้าน */
  expireDue,
  /** รวมสมาชิกซ้ำ → ย้าย/บวกตราไปคนที่เก็บไว้ (เรียกจาก member/profile.ts) */
  mergeProgress,
  /** native M5b — ขอคิวตราของทั้งสองคนก่อนแตะแต้มใน tx ของการรวมสมาชิก */
  lockStampsForMerge,
  /** สะพานจากคิว outbox — รู้แค่ tenant + id ของบิล/นัด แล้วหาระบบสมาชิกเอง */
  autoStampFromSaleEvent,
  voidStampsForSaleEvent,
  autoStampFromVisitEvent,
  /** ค่าคงที่ของกติกา (หน้าจอใช้ตัวเลขชุดเดียวกับ service) */
  STAMP_MIN_SLOTS,
  STAMP_MAX_SLOTS,
  RULE_KINDS,
  REWARD_KINDS,
  ruleConfigOf,
} from "./service";
