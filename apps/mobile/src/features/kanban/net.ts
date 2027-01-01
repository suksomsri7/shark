// กติกาเครือข่ายของบอร์ดงาน — ล้วน ไม่แตะ React/fetch (ข้อสอบ: apps/mobile/qc/kanban-k4-logic.mjs)
import { FileError } from "./files";

/** Android ของ React Native ไม่ตั้งเพดานเวลาให้คำขอเลย ⇒ ซ็อกเก็ตเงียบ = ค้างตลอดไป */
export const CALL_MS = 15_000;
/** งานอ่านหนัก (boards.table) */
export const SLOW_CALL_MS = 30_000;

/** ทำงานให้จบในเวลา · เกิน = ยกเลิกคำขอแล้วโยน (ปลายทางเห็นเป็น "ไม่ได้คำตอบ" เหมือนเน็ตหลุด) · `stop` = ผู้เรียกไม่ต้องการคำตอบแล้ว */
export function withDeadline<T>(ms: number, run: (signal: AbortSignal) => Promise<T>, stop?: AbortSignal): Promise<T> {
  const ctl = new AbortController();
  return new Promise<T>((ok, no) => {
    const quit = () => {
      no(new Error("stopped"));
      ctl.abort();
    };
    if (stop?.aborted) return quit();
    stop?.addEventListener("abort", quit);
    const h = setTimeout(() => {
      no(new Error("timeout"));
      ctl.abort();
    }, ms);
    run(ctl.signal)
      .then(ok, no)
      .finally(() => {
        clearTimeout(h);
        stop?.removeEventListener("abort", quit);
      });
  });
}

const read = (e: unknown) => (typeof e === "object" && e !== null ? (e as { status?: unknown; code?: unknown }) : {});
export const statusOf = (e: unknown): number | null => (typeof read(e).status === "number" ? (read(e).status as number) : null);
export const codeOf = (e: unknown): string => (typeof read(e).code === "string" ? (read(e).code as string) : "");

/** ไม่ได้คำตอบจากระบบจริง ๆ (เน็ตหลุด · หมดเวลา · ตัวกลางตอบแทนโดยไม่มีซองของเรา) ⇒ ไม่รู้ว่าทำไปแล้วหรือยัง — ส่งซ้ำด้วยคีย์เดิมได้ */
export function unanswered(e: unknown): boolean {
  if (e instanceof FileError) return false; // ตัวไฟล์มีปัญหา ยังไม่ได้ส่งอะไร
  const s = statusOf(e);
  return s === null || (codeOf(e) === "error" && !(s >= 400 && s < 500));
}
/** 409 ที่มีได้หลายเหตุ (มีคนแก้ก่อน · คอลัมน์เต็ม · บอร์ดอยู่ในคลัง) — คำสั่งเขียนไม่บอกว่าเหตุไหน (`lib/api/idempotency.ts` ทิ้ง `details`) ⇒ อ่านบอร์ดยืนยัน */
export const clashed = (e: unknown) => statusOf(e) === 409 && codeOf(e) === "state_conflict";
/** ดูบอร์ดจริงแล้วพบว่าอยู่ในคลัง — ไม่ใช่คำตอบของเซิร์ฟเวอร์ (ข้อความอยู่ใน api.ts `kbErrorText`) */
export class ShelvedError extends Error {}
/** เซิร์ฟเวอร์ยังทำคำสั่งคีย์นี้อยู่ */
export const inProgress = (e: unknown) => codeOf(e) === "idempotency_in_progress";

/** ประตูแอปบอกว่าไม่มีเส้นทางนี้ (src/lib/api/dispatch.ts · app-gateway.ts)
 *  405 method_not_allowed = มีเส้นทางแต่คนละ method · 404 not_found = ไม่มีเส้นทาง
 *  🔴 404 ของ "ไม่พบการ์ด/บอร์ด" ใช้รหัสเดียวกัน ⇒ แยกด้วยข้อความอังกฤษคงที่ของประตู */
export function isUnknownOp(e: unknown): boolean {
  if (statusOf(e) === 405) return codeOf(e) === "method_not_allowed";
  const en = (e as { messageEn?: unknown } | null)?.messageEn;
  return statusOf(e) === 404 && codeOf(e) === "not_found" && typeof en === "string" && /^No (API )?operation matches this path\.?$/.test(en);
}

const POLL_MS = 2000;
const POLLS = 3;
/** โหลดของจริงหลังคำสั่งล้มไม่สำเร็จ (เน็ตยังไม่กลับ) ⇒ ลองเองเป็นระยะ */
export const RESYNC_MS = [3000, 6000, 12_000, 30_000, 30_000, 30_000];

const WAITS = 5;
/** ส่งถี่เกินเพดาน: เซิร์ฟเวอร์บอกว่าต้องรอกี่วินาที (Retry-After) · ไม่บอก = 10 */
export const waitMs = (e: unknown): number | null => {
  if (statusOf(e) !== 429) return null;
  const s = (e as { retryAfterSec?: unknown }).retryAfterSec;
  return Math.min(60, Math.max(1, typeof s === "number" && Number.isFinite(s) ? s : 10)) * 1000;
};

/** `onWait` = ผู้เรียกยอมรอเมื่อส่งถี่เกินเพดาน (งานหลายใบ) แล้วส่งใหม่ด้วยคีย์เดิม · ไม่ส่ง = 429 เป็นข้อผิดพลาดปกติ
 *  ส่งคำสั่งเขียน (`go` ต้องใช้คีย์เดิมทุกครั้ง): ไม่ได้คำตอบ ⇒ ส่งซ้ำหนึ่งครั้ง · เซิร์ฟเวอร์ยังทำอยู่ ⇒ รอแล้วถามผล */
export async function sendKeyed<T>(go: () => Promise<T>, sleep: (ms: number) => Promise<void>, onWait?: () => void, maxPolls = POLLS): Promise<T> {
  let resent = false;
  let waits = 0;
  for (let polls = 0; ; ) {
    try {
      return await go();
    } catch (e) {
      const rest = onWait ? waitMs(e) : null;
      if (rest !== null && waits < WAITS) {
        waits++;
        onWait!();
        await sleep(rest + 500);
      } else if (unanswered(e) && !resent) resent = true;
      else if (inProgress(e) && polls < maxPolls) {
        polls++;
        await sleep(POLL_MS);
      } else throw e;
    }
  }
}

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
