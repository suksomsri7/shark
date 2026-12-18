// ─────────────────────────────────────────────────────────────
// ticket/numbering.ts — เลขออเดอร์ตั๋ว V2 + รหัสตั๋วรายใบ · RUN TRIPS K1.1
// ใบ ledger/trips-briefs/K1.1-current.md §3.1 · สัญญา CC §K · มติผู้คุม รอบ 2 ข้อ 13–14 (OC-9)
//
// 🔴 เลขออเดอร์ = `<X4>-<YY><MM>-<NNNN>` · YY = (ค.ศ. ของ localDate + 543) mod 100 · MM ของ localDate · เกิน 9999 ⇒ 5 หลักขึ้นไป
//    ตัวนับ = SellCounter (series = X4 · period = YYMM) ต่อ tenant · คำสั่งเดียว INSERT … ON CONFLICT DO UPDATE … RETURNING ใน tx ของผู้เรียก (ชั้น 2c)
//    ไม่ใช้ max+1 · tx ล้ม ⇒ เลขคืน (rollback)
// 🔴 รหัสตั๋วรายใบคง `TK-` + 10 ตัวสุ่ม crypto (แบบเดิม service.genCode — ห้าม Math.random) · กันชน unique(unitId, code) ด้วยการสุ่มใหม่
// ─────────────────────────────────────────────────────────────
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { randomCode } from "@/lib/core/hash";

type Tx = Prisma.TransactionClient;

const PREFIX_RE = /^[A-Z]{1,4}$/;
const YMD_RE = /^(\d{4})-(\d{2})-\d{2}$/;

/** งวด = ปี พ.ศ. 2 หลัก + เดือน ของวันเข้าชม (YYYY-MM-DD เวลาไทย) · รูปผิด ⇒ "" */
export function ticketPeriodOf(localDate: string): string {
  const m = YMD_RE.exec(typeof localDate === "string" ? localDate : "");
  if (!m) return "";
  return `${String((Number(m[1]) + 543) % 100).padStart(2, "0")}${m[2]}`;
}
/** PREFIX-งวด-ลำดับ (4 หลัก · ≥ 10000 ใช้เลขเต็ม) */
export function formatTicketCode(prefix: string, period: string, seq: number): string {
  return `${prefix}-${period}-${seq >= 10_000 ? String(seq) : String(seq).padStart(4, "0")}`;
}

/** เลขออเดอร์ถัดไปของ (tenant, prefix, เดือนเข้าชม) — ชั้น 2c ใน tx ของผู้เรียก · prefix/วันที่ผิดรูป ⇒ throw */
export async function nextTicketCodeInTx(tx: Tx, input: { tenantId: string; prefix: string; localDate: string }): Promise<string> {
  const period = ticketPeriodOf(input.localDate);
  if (!PREFIX_RE.test(input.prefix) || !period) throw new Error("[ticket/numbering] อักษรนำเลขออเดอร์หรือวันเข้าชมผิดรูป");
  const id = `sc_${randomUUID().replace(/-/g, "")}`;
  const rows = await tx.$queryRaw<{ seq: number }[]>`
    INSERT INTO "SellCounter" ("id", "tenantId", "series", "period", "seq") VALUES (${id}, ${input.tenantId}, ${input.prefix}, ${period}, 1)
    ON CONFLICT ("tenantId", "series", "period") DO UPDATE SET "seq" = "SellCounter"."seq" + 1, "updatedAt" = now()
    RETURNING "seq"`;
  const seq = rows[0]?.seq;
  if (typeof seq !== "number") throw new Error("[ticket/numbering] จองเลขออเดอร์ไม่สำเร็จ");
  return formatTicketCode(input.prefix, period, seq);
}

const ADMISSION_ALPHABET = "ACDEFGHJKLMNPQRSTUVWXY3456789";
/** รหัสตั๋วรายใบ (บัตรผ่าน · checkIn ค้นด้วยรหัสตรง ๆ) — crypto เสมอ */
export function admissionCode(): string {
  return `TK-${randomCode(10, ADMISSION_ALPHABET)}`;
}

/** ออกตั๋วรายใบ (1 ใบ/ที่) ในธุรกรรมของผู้เรียก (ชั้น 2b) */
export async function insertAdmissionsTx(
  tx: Tx,
  base: { tenantId: string; unitId: string; eventId: string; orderId: string; sessionId: string },
  items: readonly { ticketTypeId: string; priceSatang: number; validFrom?: Date | null; validTo?: Date | null; maxEntries?: number }[], // K1.2 a3-1 ▸ ฟิลด์เสริมของตั๋วไม่ระบุวัน ◂
): Promise<number> {
  let n = 0;
  for (const it of items) {
    let done = false;
    for (let attempt = 0; attempt < 5 && !done; attempt++) {
      const code = admissionCode();
      const clash = await tx.ticketAdmission.findFirst({ where: { unitId: base.unitId, code }, select: { id: true } });
      if (clash) continue;
      await tx.ticketAdmission.create({
        data: {
          ...base, ticketTypeId: it.ticketTypeId, priceSatang: it.priceSatang, code,
          ...(it.validFrom ? { validFrom: it.validFrom } : {}), ...(it.validTo ? { validTo: it.validTo } : {}), ...(it.maxEntries !== undefined ? { maxEntries: it.maxEntries } : {}),
        },
      });
      done = true;
    }
    if (!done) throw new Error("CODE_GEN_FAILED");
    n++;
  }
  return n;
}
