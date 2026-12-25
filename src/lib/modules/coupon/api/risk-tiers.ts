// risk-tiers.ts — ชั้นความเสี่ยงของคำสั่งระบบคูปอง (native B2a · วิธีเติม: ledger/native-plan/base/RISK-TIERS-HOWTO.md)
//
// ตารางโครง: ทะเบียน `coupon/api/registry.ts` อยู่บนสาขาของ session สมาชิก (M2b) — ตอนรวมให้ทะเบียนนั้นใช้ `withRisk([...], COUPON_RISK)` แล้วเติมแถว

import type { RiskTable } from "@/lib/api/risk";

export const COUPON_RISK: RiskTable = { immediateReady: null, rows: {} };
