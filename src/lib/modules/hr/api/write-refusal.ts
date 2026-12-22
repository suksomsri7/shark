// write-refusal.ts — คำปฏิเสธของบริการเขียนงานประจำวัน (ข้อความไทยคงที่ ไม่มีรหัส) → ApiError ที่มีรหัสคงที่ (ใบ HRAPI-2)
//
// บริการเหล่านี้คืน { ok: false, reason } โดยข้อความมาจากตารางคงที่ของมันเอง และ "ปฏิเสธ = ธุรกรรมไม่เขียนอะไร"
//   ข้อความที่อยู่ในตาราง ⇒ รู้แน่ว่ายังไม่ได้เขียน (nothingWritten — ใช้ Idempotency-Key เดิมลองใหม่ได้)
//   ข้อความนอกตาราง (เช่น "บันทึกไม่สำเร็จ") ⇒ รหัส FAILED ไม่ติดธง (สร้าง/คัดลอกทำทีละคน อาจเขียนไปแล้วบางส่วน)
import { nothingWritten, type ApiError } from "@/lib/api/respond";
import type { HrTargetCtx } from "./access";
import type { HrTarget } from "./op";
import { hrResultRefusal, hrUnprocessable } from "./http-errors";

/** [ข้อความของบริการ, รหัส] — ข้อความที่มีตัวแทน {n} เทียบส่วนก่อนตัวแทน */
export type RefusalTable = readonly (readonly [text: string, code: string])[];

export function writeRefusal(reason: string, table: RefusalTable): ApiError {
  const hit = table.find(([t]) => (t.includes("{") ? reason.startsWith(t.slice(0, t.indexOf("{"))) : t === reason));
  const e = hrResultRefusal({ ok: false, code: hit?.[1] ?? "FAILED", reason });
  return hit ? nothingWritten(e) : e;
}

/**
 * `target` เจอเหตุที่ "ข้อมูลไม่เปิดให้ทำ" (ไม่ใช่เรื่องสิทธิ์): ตอนเสนอ = บอกเหตุผลเลย ไม่สร้างการ์ด ·
 * ตอนคนกดยืนยัน = ปล่อยให้บริการปฏิเสธเอง (ข้อเสนอเป็น FAILED พร้อมเหตุผลจริง ไม่ใช่ "ไม่มีสิทธิ์")
 */
export function notPossible(c: Pick<HrTargetCtx, "actor">, reasonTh: string): HrTarget {
  if (c.actor.kind === "user") return { ok: false, gone: true };
  throw hrUnprocessable(reasonTh);
}
