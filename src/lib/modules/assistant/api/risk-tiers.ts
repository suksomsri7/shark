// risk-tiers.ts — ชั้นของคำสั่งตั้งค่าผู้ช่วยเอง (native B2c · วิธีเติม: ledger/native-plan/base/RISK-TIERS-HOWTO.md)
//
// มติเจ้าของ 24 ธ.ค.: AI เสนอเปิดสวิตช์ได้แต่เป็นชั้น 4 เสมอ · เสนอปิดก็เป็นข้อเสนอเหมือนกัน (3 = ไม่มีวันทำทันที) · คนกดปิดบนจอมีผลทันที (ชั้นใช้กับผู้ช่วยเท่านั้น)

import type { RiskRow, RiskTable } from "@/lib/api/risk";

const setSwitch = (id: string, why: string): RiskRow => ({
  tier: 3,
  why: "ปิดทำทันที — AI เสนอได้ แต่คนต้องยืนยัน",
  undo: id,
  byInput: [{ field: "enabled", notIn: [false], tier: 4, why }],
});

export const ASSISTANT_RISK: RiskTable = {
  immediateReady: null,
  rows: {
    "immediate.get": { tier: 1, why: "อ่าน" },
    "immediate.set": setSwitch("immediate.set", "เปิด = ให้ AI ทำงานในระบบนี้โดยไม่ต้องมีคนกด (สิทธิ์)"),
    "connections.list": { tier: 1, why: "อ่าน" },
    "connections.immediate.set": setSwitch("connections.immediate.set", "เปิด = ให้แอปที่เชื่อมทำงานในนามคนนี้โดยไม่ต้องกด (สิทธิ์)"),
  },
};
