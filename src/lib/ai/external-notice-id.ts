// external-notice-id.ts — รหัสแถวของแจ้งเตือน "มีรายการรออนุมัติ" จาก AI ภายนอก (pure) · external-proposal-notify.ts เขียน · ศูนย์แจ้งเตือนบนเว็บใช้รู้ว่าแถวนี้ลิงก์ไปหน้ารออนุมัติ
export const EXTERNAL_NOTICE_ID_PREFIX = "xpn-";
export const isExternalProposalNotice = (id: string): boolean => id.startsWith(EXTERNAL_NOTICE_ID_PREFIX);
