// op.ts — ประกาศ op ของ API "ระบบคูปอง" (native M2b) — ร้านที่เปิดแต่คูปอง ไม่มีระบบสมาชิก
//
// 🔴 ห้าม import `./registry` จากที่นี่ (วงกลม registry → ops → op) · ห้าม import โมดูลสมาชิก (สมาชิกเป็นผู้เรียกคูปอง ไม่ใช่กลับกัน — fitness F2)

import type { ZodType } from "zod";
import { defineOp, type ApiOp } from "@/lib/api/op";

/** บันทึกประกอบแถว audit: คูปองใบไหน + ค่าเดิม/ค่าใหม่ — ผูกกับคำตอบด้วย WeakMap ผู้เรียกไม่เห็น (แบบเดียวกับ `member/api/op.ts`) */
type AuditNote = { couponId: string; extra?: Record<string, unknown> };
const notes = new WeakMap<object, AuditNote>();
const noteOf = (d: unknown): AuditNote | undefined => (typeof d === "object" && d !== null ? notes.get(d) : undefined);

export function audited<T extends object>(data: T, couponId: string, extra?: Record<string, unknown>): T {
  notes.set(data, { couponId, extra });
  return data;
}

export function defineCouponOp<S extends ZodType | undefined = undefined>(def: Omit<Parameters<typeof defineOp<S>>[0], "module" | "auditAction">): ApiOp {
  return defineOp<S>({
    auditTarget: (a) => {
      const n = noteOf(a.data);
      return n ? { targetType: "Coupon", targetId: n.couponId } : null;
    },
    auditExtra: (a) => noteOf(a.data)?.extra ?? null,
    ...def,
    module: "coupon",
    auditAction: `coupon.api.${def.id}`,
  });
}
