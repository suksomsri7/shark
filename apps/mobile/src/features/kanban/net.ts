// กติกาเครือข่ายของบอร์ดงาน — ล้วน ไม่แตะ React/fetch (ข้อสอบ: apps/mobile/qc/kanban-k4-logic.mjs)

/** Android ของ React Native ไม่ตั้งเพดานเวลาให้คำขอเลย ⇒ ซ็อกเก็ตเงียบ = ค้างตลอดไป */
export const CALL_MS = 15_000;
/** งานอ่านหนัก (boards.table) */
export const SLOW_CALL_MS = 30_000;

/** ทำงานให้จบในเวลา · เกิน = ยกเลิกคำขอแล้วโยน (ปลายทางเห็นเป็น "ไม่ได้คำตอบ" เหมือนเน็ตหลุด) */
export function withDeadline<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctl = new AbortController();
  return new Promise<T>((ok, no) => {
    const h = setTimeout(() => {
      no(new Error("timeout"));
      ctl.abort();
    }, ms);
    run(ctl.signal)
      .then(ok, no)
      .finally(() => clearTimeout(h));
  });
}

const read = (e: unknown) => (typeof e === "object" && e !== null ? (e as { status?: unknown; code?: unknown }) : {});
export const statusOf = (e: unknown): number | null => (typeof read(e).status === "number" ? (read(e).status as number) : null);
export const codeOf = (e: unknown): string => (typeof read(e).code === "string" ? (read(e).code as string) : "");

/** ไม่ได้คำตอบจากระบบจริง ๆ (เน็ตหลุด · หมดเวลา · ตัวกลางตอบแทนโดยไม่มีซองของเรา) ⇒ ไม่รู้ว่าทำไปแล้วหรือยัง — ส่งซ้ำด้วยคีย์เดิมได้ */
export function unanswered(e: unknown): boolean {
  const s = statusOf(e);
  return s === null || (codeOf(e) === "error" && !(s >= 400 && s < 500));
}
/** เซิร์ฟเวอร์ยังทำคำสั่งคีย์นี้อยู่ */
export const inProgress = (e: unknown) => codeOf(e) === "idempotency_in_progress";

/** คีย์กันซ้ำของแผ่นเพิ่มการ์ด: หนึ่งคีย์ต่อ "คอลัมน์ + ข้อความ" หนึ่งความพยายาม
 *  คงคีย์เดิมเฉพาะเมื่อยังไม่รู้ผล (ส่งซ้ำแล้วไม่ได้การ์ดซ้ำ) · ได้คำตอบแล้วไม่ว่าสำเร็จหรือล้ม = คีย์ใหม่ (เซิร์ฟเวอร์เก็บผลล้มไว้ตอบซ้ำ 24 ชม.) */
export function addAttempt(newKey: () => string) {
  let sent: { columnId: string; text: string; key: string } | null = null;
  return {
    keyFor(columnId: string, text: string): string {
      if (sent?.columnId !== columnId || sent.text !== text) sent = { columnId, text, key: newKey() };
      return sent.key;
    },
    settled(e: unknown = null): void {
      if (e === null || !(unanswered(e) || inProgress(e))) sent = null;
    },
  };
}
