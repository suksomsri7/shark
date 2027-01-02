// กติกาเครือข่ายของ CRM (คัดจาก features/kanban/net.ts · รวมเป็นของกลางเมื่อฐานออกตัวเรียก API) — ล้วน ไม่แตะ React/fetch

/** Android ของ React Native ไม่ตั้งเพดานเวลาให้คำขอเลย ⇒ ซ็อกเก็ตเงียบ = ค้างตลอดไป */
export const CALL_MS = 15_000;

/** ทำงานให้จบในเวลา · เกิน = ยกเลิกคำขอแล้วโยน (ปลายทางเห็นเป็น "ไม่ได้คำตอบ" เหมือนเน็ตหลุด) */
export function withDeadline<T>(ms: number, run: (signal: AbortSignal) => Promise<T>, outer?: AbortSignal): Promise<T> {
  const ctl = new AbortController();
  return new Promise<T>((ok, no) => {
    // ผู้เรียกยกเลิกเอง (คำค้นเก่า) ⇒ ตัดคำขอทิ้งทันที
    if (outer) {
      const stop = () => {
        no(new Error("aborted"));
        ctl.abort();
      };
      if (outer.aborted) return stop();
      outer.addEventListener("abort", stop, { once: true });
    }
    const h = setTimeout(() => {
      no(new Error("timeout"));
      ctl.abort();
    }, ms);
    run(ctl.signal)
      .then(ok, no)
      .finally(() => clearTimeout(h));
  });
}

const read = (e: unknown) => (typeof e === "object" && e !== null ? (e as { status?: unknown; code?: unknown; detail?: unknown; hint?: unknown }) : {});
export const statusOf = (e: unknown): number | null => (typeof read(e).status === "number" ? (read(e).status as number) : null);
export const codeOf = (e: unknown): string => (typeof read(e).code === "string" ? (read(e).code as string) : "");

/** ไม่ได้คำตอบจากระบบจริง ๆ (เน็ตหลุด · หมดเวลา · ตัวกลางตอบแทนโดยไม่มีซองของเรา) ⇒ ไม่รู้ว่าทำไปแล้วหรือยัง — ส่งซ้ำด้วยคีย์เดิมได้ */
export function unanswered(e: unknown): boolean {
  const s = statusOf(e);
  return s === null || (codeOf(e) === "error" && !(s >= 400 && s < 500));
}
/** คำตอบนี้เป็นของเดิมที่เซิร์ฟเวอร์จำไว้กับรหัสกันซ้ำ (หัว Idempotent-Replayed) — ครั้งนี้ไม่ได้ทำอะไรใหม่ */
export const isReplay = (e: unknown): boolean => typeof e === "object" && e !== null && (e as { replayed?: unknown }).replayed === true;
/** 422 ข้อความกลางของเซิร์ฟเวอร์ (respond.ts: ข้อผิดพลาดที่ไม่รู้จัก รวมสายขาดหลังบันทึก) = ไม่รู้ผล ไม่ใช่ข้อมูลผิด (C2b R3-2) */
export const vague = (e: unknown): boolean => statusOf(e) === 422 && typeof read(e).detail === "string" && /^ทำรายการไม่สำเร็จ\s*—\s*ลองใหม่อีกครั้ง/.test((read(e).detail as string).trim());
/** ค่าที่จอส่งไปกันทับ (`expected`) ไม่ตรงกับค่าปัจจุบัน — ไม่มีอะไรถูกเขียน (409 ตัวอื่นที่ใช้รหัสเดียวกันไม่มี hint นี้) */
export const isClash = (e: unknown): boolean => codeOf(e) === "state_conflict" && typeof read(e).hint === "string" && (read(e).hint as string).startsWith("current: ");
/** เซิร์ฟเวอร์ยังทำคำสั่งคีย์นี้อยู่ */
export const inProgress = (e: unknown) => codeOf(e) === "idempotency_in_progress";

/** เซิร์ฟเวอร์ยังทำคำสั่งเดิมอยู่: ถามผลซ้ำกี่ครั้ง ห่างกันเท่าไร */
export type Patience = { polls: number; every: number };
const PATIENCE: Patience = { polls: 3, every: 2000 };
/** โหลดของจริงหลังคำสั่งล้มไม่สำเร็จ (เน็ตยังไม่กลับ) ⇒ ลองเองเป็นระยะ */
export const RESYNC_MS = [3000, 6000, 12_000, 30_000, 30_000, 30_000];

/** ส่งคำสั่งเขียน (`go` ต้องใช้คีย์เดิมทุกครั้ง): ไม่ได้คำตอบ ⇒ ส่งซ้ำหนึ่งครั้ง · เซิร์ฟเวอร์ยังทำอยู่ ⇒ รอแล้วถามผล */
export async function sendKeyed<T>(go: () => Promise<T>, sleep: (ms: number) => Promise<void>, wait = PATIENCE): Promise<T> {
  let resent = false;
  for (let polls = 0; ; ) {
    try {
      return await go();
    } catch (e) {
      if (unanswered(e) && !resent) resent = true;
      else if (inProgress(e) && polls < wait.polls) {
        polls++;
        await sleep(wait.every);
      } else throw e;
    }
  }
}

/** คีย์กันซ้ำของฟอร์ม/แผ่น: หนึ่งคีย์ต่อเนื้อที่ส่งหนึ่งแบบ
 *  คงคีย์เดิมเฉพาะเมื่อยังไม่รู้ผล (ส่งซ้ำแล้วไม่ได้ของซ้ำ) · ได้คำตอบแล้วไม่ว่าสำเร็จหรือล้ม = คีย์ใหม่ (เซิร์ฟเวอร์เก็บผลล้มไว้ตอบซ้ำ 24 ชม.) */
export function attempt(newKey: () => string) {
  let sent: { body: string; key: string } | null = null;
  return {
    keyFor(body: unknown): string {
      const s = JSON.stringify(body);
      if (sent?.body !== s) sent = { body: s, key: newKey() };
      return sent.key;
    },
    settled(e: unknown = null): void {
      if (e === null || !sameKey(e)) sent = null;
    },
  };
}
/** หลายคำสั่งใช้ร่วมกัน (จอรายตัว): หนึ่งคีย์ต่อหนึ่งเนื้อที่ส่ง · คำสั่งอื่นที่ส่งคั่นไม่ทำให้คีย์ที่ยังไม่รู้ผลหาย
 *  🔴 `slot` = คำสั่งที่ "ตั้งค่า" ของช่องเดียวกัน (ความยินยอม · สถานะ · ผู้ดูแล …): ส่งค่าอื่นของช่องนั้นไปแล้ว คีย์ของค่าก่อนหน้าใช้ต่อไม่ได้
 *     ไม่งั้น ก (ไม่รู้ผล) → ข → ก = เซิร์ฟเวอร์ตอบซ้ำผลเก่าของ ก โดยไม่บันทึก ค่าจริงค้างที่ ข ทั้งที่จอบอก ก */
export function keyring(newKey: () => string) {
  const unsure = new Map<string, { key: string; slot: string | null }>();
  const nameOf = (body: unknown) => JSON.stringify(body);
  return {
    keyFor(body: unknown, slot: string | null = null): string {
      const s = nameOf(body);
      if (slot !== null) for (const [n, x] of unsure) if (x.slot === slot && n !== s) unsure.delete(n);
      const k = unsure.get(s)?.key ?? newKey();
      unsure.set(s, { key: k, slot });
      return k;
    },
    /** รู้ค่าจริงของช่องนี้จากเซิร์ฟเวอร์แล้ว ⇒ การส่งครั้งต่อไปเป็นคำสั่งใหม่ (ค่าอาจถูกคนอื่นเปลี่ยนหลังคำขอเก่า) */
    forget(slot: string): void {
      for (const [n, x] of unsure) if (x.slot === slot) unsure.delete(n);
    },
    settled(body: unknown, e: unknown = null): void {
      if (e === null || !sameKey(e)) unsure.delete(nameOf(body));
    },
  };
}
/** ยังไม่รู้ผล ⇒ ส่งซ้ำด้วยคีย์เดิมไม่ได้ของซ้ำ */
export const sameKey = (e: unknown): boolean => unanswered(e) || inProgress(e);

/** ผลของคำสั่งเขียนที่ล้ม "ไม่รู้แน่" ไหม (เซิร์ฟเวอร์อาจบันทึกไปแล้ว) — ใช้เลือกข้อความ: ห้ามบอกว่า "ยังไม่ได้บันทึก" */
export const unsureOf = (e: unknown): boolean => sameKey(e) || codeOf(e) === "idempotency_outcome_unknown" || (statusOf(e) ?? 0) >= 500 || vague(e);

/** ได้คำตอบแล้วแต่คำตอบนั้นไม่บอกว่าบันทึกไปหรือยัง (422 ข้อความกลาง · 5xx) — ใช้กับคำสั่งเขียนเท่านั้น */
export const answeredUnsure = (e: unknown): boolean => vague(e) || (!unanswered(e) && (statusOf(e) ?? 0) >= 500);

/** ปุ่มบันทึกที่สร้างของได้ชิ้นเดียว: กดซ้ำระหว่างส่ง/หลังสำเร็จ (จอกำลังเลื่อนออก) = ไม่ทำอะไร · ล้ม = กดใหม่ได้ */
export function saveOnce(newKey: () => string) {
  const tries = attempt(newKey);
  let state: "idle" | "busy" | "done" = "idle";
  return {
    start(): boolean {
      if (state !== "idle") return false;
      state = "busy";
      return true;
    },
    keyFor: tries.keyFor,
    fail(e: unknown): void {
      tries.settled(e);
      state = "idle";
    },
    /** ยังไม่ได้ส่งอะไร */
    cancel(): void {
      state = "idle";
    },
    done(): void {
      state = "done";
    },
  };
}
