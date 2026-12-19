// pii-keys.ts — audit 1214 S2-A (R3 กลาง 14): รายการคีย์ข้อมูลส่วนบุคคล **ชุดเดียว** ของผู้ช่วย AI
//   ใช้ทั้งตัวปิดบังผลเครื่องมือ (`ai/tools.ts maskToolOutput`) และตัวกรอง entity ของเลขา (`ai/secretary/actions.ts isPiiKey`)
//   เดิมตัวปิดบังยกเว้นคีย์ที่ลงท้าย Id/No/Code และขึ้นต้น "เลขที่" ⇒ เลขผู้เสียภาษี (taxId) · เลขบัญชีธนาคาร (accountNo) · พร้อมเพย์ (promptpayId) หลุดเต็ม
//   pure (ไม่มี import) — ใช้ได้ทุกชั้น
/** คีย์อังกฤษ (ชื่อฟิลด์) + คีย์ไทย (ผลเครื่องมือบัญชีที่แปลชื่อแล้ว) ที่ถือเป็นข้อมูลส่วนบุคคล/ข้อมูลการเงินของบุคคล */
export const PII_KEY_RE =
  /taxId|lineId|lineUserId|promptpay|phone|mobile|email|citizen|passport|bankAccount|accountNo|accountNumber|payeeAccount|ผู้เสียภาษี|เลขที่บัญชี|บัญชีธนาคาร|พร้อมเพย์|โทรศัพท์|อีเมล|บัตรประชาชน|หนังสือเดินทาง/i;

export function isPiiKey(k: string): boolean {
  return typeof k === "string" && PII_KEY_RE.test(k);
}
